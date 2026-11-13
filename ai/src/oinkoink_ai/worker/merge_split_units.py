"""같은 블록이 모집단위 둘로 쪼개진 공고 버전을 하나로 합친 차수 만들기(772, 일회성).

LLM이 같은 단지를 이름만 다른 모집단위 둘로 낸 공고가 있다
(화성동탄2 「A4-1블록」·「화성동탄2 A4-1블록」). 추출은 natural_key(`이름|시군구`)가
다르면 합치지 않아, 주택 탭에 같은 블록이 두 장 보이고 임대조건이 주택형별로 양쪽에
나뉜다. -684가 공급 배정을 둘에 같은 묶음으로 넣어 배정은 양쪽이 같다.

`relocate-evidence`(-615)처럼 공개 차수를 되읽어 고친 결과를 다음 차수로 돌려준다.
LLM은 부르지 않는다.
- 쌍: 블록 번호가 같고, 한쪽 이름은 지명 없는 코드(「A4-1블록」)이고 다른 쪽은 지명이
  있으며, 공급 배정(경로·주택형·호수·묶음)이 똑같다. 배정이 다르면 다른 물량일 수 있어
  합치지 않는다.
- 남길 쪽은 지명 없는 쪽이다(시·도·시군구가 채워져 있다). 빼는 쪽의 임대조건은 남길
  쪽으로 옮기고 natural_key 앞부분을 남길 쪽 키로 바꾼다. 빼는 쪽 배정은 지운다.

서버 컨테이너에 이 파일이 아직 없으면 표준 입력으로 넘겨 돌린다. 기본은 읽기만 한다.
  sudo docker exec -i -e PYTHONIOENCODING=utf-8 oinkoink-ai-worker \
      python -I - NV-LH-2015122300020958-1 [--apply] < merge_split_units.py
"""

from __future__ import annotations

import argparse
import json
import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.schema.result import ExtractionResult

# 지명 부분을 볼 때 빼는 낱말. FE `complexMap.ts`의 `getNameCore`와 같은 규칙이다
_NAME_NOISE_WORDS = (
    "공공임대",
    "국민임대",
    "영구임대",
    "행복주택",
    "아파트",
    "역세권",
    "블록",
    "단지",
)
_BLOCK_CODE = re.compile(r"([A-Za-z]+|[가-힣]{1,3})?-?(\d+(?:-\d+)?)\s*블록")
# 원문·설명 칸은 그대로 두고 객체 행만 고친다
_SOURCE_KEYS = frozenset({"notice_version", "document", "clause", "change_summary"})


@dataclass
class UnitPair:
    kept: dict[str, Any]
    removed: dict[str, Any]
    moved_rent_conditions: int = 0
    removed_allocations: int = 0


@dataclass
class UnitMerge:
    """합친 결과. 합칠 쌍이 없으면 `result`는 None이다."""

    result: ExtractionResult | None
    unit_pairs: list[UnitPair] = field(default_factory=list)
    before: dict[str, int] = field(default_factory=dict)
    after: dict[str, int] = field(default_factory=dict)

    @property
    def pairs(self) -> list[tuple[str, str]]:
        return [(p.kept["name"], p.removed["name"]) for p in self.unit_pairs]

    def to_report(self) -> dict[str, Any]:
        return {
            "pairs": [
                {
                    "kept": p.kept["name"],
                    "removed": p.removed["name"],
                    "moved_rent_conditions": p.moved_rent_conditions,
                    "removed_allocations": p.removed_allocations,
                }
                for p in self.unit_pairs
            ],
            **{f"{key}_before": value for key, value in self.before.items()},
            **{f"{key}_after": value for key, value in self.after.items()},
        }


def merge_split_units(result: ExtractionResult, *, revision: int) -> UnitMerge:
    """쪼개진 모집단위 쌍을 찾아 합친 다음 차수(`revision`)를 돌려준다."""
    dumped = result.model_dump(mode="json", by_alias=True)
    if dumped.get("change_summary"):
        raise ValueError("정정 요약이 있는 공고 버전은 합치지 않는다")
    unit_pairs = _list_unit_pairs(dumped)
    merge = UnitMerge(result=None, unit_pairs=unit_pairs, before=_count_rows(dumped))
    if not unit_pairs:
        return merge
    data = _replace_rows(dumped, unit_pairs)
    for key, rows in data.items():
        if key in _SOURCE_KEYS:
            continue
        for row in rows:
            if "rule_revision" in row:
                row["rule_revision"] = revision
    data["notice_version"] = [{**dumped["notice_version"][0], "rule_revision": revision}]
    merge.after = _count_rows(data)
    merge.result = ExtractionResult.model_validate(data)
    return merge


def _get_name_core(name: str) -> str:
    core = re.sub(r"[^가-힣]", "", re.sub(r"\([^)]*\)", "", name))
    for word in _NAME_NOISE_WORDS:
        core = core.replace(word, "")
    return core


def _find_block_code(name: str) -> str | None:
    match = _BLOCK_CODE.search(name)
    return f"{match.group(1) or ''}{match.group(2)}".upper() if match else None


def _list_allocation_keys(dumped: dict[str, Any], unit_id: str) -> list[tuple[Any, ...]]:
    return sorted(
        (a["apply_track_id"], a["house_type"], a["units"], a.get("allocation_group_id") or "")
        for a in dumped["supply_allocation"]
        if a.get("recruit_unit_id") == unit_id
    )


def _list_unit_pairs(dumped: dict[str, Any]) -> list[UnitPair]:
    """블록 번호가 같은 지명 없는 모집단위·지명 있는 모집단위 쌍 중 배정이 똑같은 것."""
    code_only: dict[str, list[dict[str, Any]]] = {}
    with_place: dict[str, list[dict[str, Any]]] = {}
    for unit in dumped["recruit_unit"]:
        block = _find_block_code(unit["name"])
        if block is None:
            continue
        target = with_place if _get_name_core(unit["name"]) else code_only
        target.setdefault(block, []).append(unit)
    pairs = []
    for block, kept_units in code_only.items():
        removed_units = with_place.get(block, [])
        # 한 블록에 하나씩일 때만 합친다(여럿이면 어느 것끼리인지 알 수 없다)
        if len(kept_units) != 1 or len(removed_units) != 1:
            continue
        kept, removed = kept_units[0], removed_units[0]
        kept_keys = _list_allocation_keys(dumped, kept["recruit_unit_id"])
        if kept_keys and kept_keys == _list_allocation_keys(dumped, removed["recruit_unit_id"]):
            pairs.append(UnitPair(kept=kept, removed=removed))
    return pairs


def _replace_rows(dumped: dict[str, Any], unit_pairs: Sequence[UnitPair]) -> dict[str, Any]:
    """빼는 모집단위를 지우고 그 임대조건은 남길 쪽으로 옮기고 배정은 지운다."""
    by_removed_id = {p.removed["recruit_unit_id"]: p for p in unit_pairs}
    data = {
        key: [dict(row) for row in rows] if isinstance(rows, list) else rows
        for key, rows in dumped.items()
    }
    data["recruit_unit"] = [
        u for u in data["recruit_unit"] if u["recruit_unit_id"] not in by_removed_id
    ]
    allocations = []
    for allocation in data["supply_allocation"]:
        pair = by_removed_id.get(allocation.get("recruit_unit_id"))
        if pair is None:
            allocations.append(allocation)
        else:
            pair.removed_allocations += 1
    data["supply_allocation"] = allocations
    for rent in data["rent_condition"]:
        pair = by_removed_id.get(rent.get("recruit_unit_id"))
        if pair is None:
            continue
        rent["recruit_unit_id"] = pair.kept["recruit_unit_id"]
        removed_key, kept_key = pair.removed["natural_key"], pair.kept["natural_key"]
        if rent["natural_key"].startswith(f"{removed_key}|"):
            rent["natural_key"] = kept_key + rent["natural_key"][len(removed_key) :]
        pair.moved_rent_conditions += 1
    return data


def _count_rows(data: dict[str, Any]) -> dict[str, int]:
    return {
        "units": len(data["recruit_unit"]),
        "rent_conditions": len(data["rent_condition"]),
        "allocations": len(data["supply_allocation"]),
        "unit_count_sum": sum(a["units"] for a in data["supply_allocation"]),
        "recruited_units": _count_recruited_units(data["supply_allocation"]),
    }


def _count_recruited_units(allocations: Sequence[dict[str, Any]]) -> int:
    """모집 인원. 같은 묶음(`allocation_group_id`)은 한 번만 센다(BE A11·A15 호수와 같은 규칙)."""
    ungrouped = sum(a["units"] for a in allocations if not a.get("allocation_group_id"))
    grouped: dict[str, int] = {}
    for a in allocations:
        if a.get("allocation_group_id"):
            group = a["allocation_group_id"]
            grouped[group] = max(grouped.get(group, 0), a["units"])
    return ungrouped + sum(grouped.values())


def main(argv: Sequence[str] | None = None) -> int:
    from oinkoink_ai.core.config import get_settings
    from oinkoink_ai.store.db import open_connection
    from oinkoink_ai.store.notice_store import (
        get_extraction_result,
        get_latest_rule_revision,
        save_notice_revision,
    )

    parser = argparse.ArgumentParser(description="쪼개진 모집단위를 합친 차수 만들기(772)")
    parser.add_argument("notice_version_ids", nargs="+", help="공고 버전 id(예: NV-M08-1)")
    parser.add_argument("--apply", action="store_true", help="새 차수를 저장·공개한다")
    args = parser.parse_args(argv)
    settings = get_settings()
    for version_id in args.notice_version_ids:
        with open_connection(settings) as conn:
            conn.read_only = not args.apply
            result = get_extraction_result(conn, version_id)
            revision = get_latest_rule_revision(conn, version_id) + 1
            merge = merge_split_units(result, revision=revision)
            report = {"notice_version_id": version_id, "revision": revision, **merge.to_report()}
            print(json.dumps(report, ensure_ascii=False, indent=2))
            if not args.apply or merge.result is None:
                continue
            saved = save_notice_revision(conn, merge.result)
            print(f"{version_id}: 차수 {saved.rule_revision} 저장, 공개={saved.published}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
