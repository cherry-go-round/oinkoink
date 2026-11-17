"""갈라진 모집단위를 합친 다음 차수 만들기(772·782, 일회성).

LLM이 같은 단지를 모집단위 둘 이상으로 낸 공개 차수를 되읽어, 파이프라인과 같은 규칙
(`unit_merge.merge_split_recruit_units`)으로 합친 결과를 다음 차수로 돌려준다. 782 전에 저장한
공고를 고칠 때 쓴다. `relocate-evidence`(-615)처럼 LLM은 부르지 않는다.

- 엇갈린 모양: 배정은 한 모집단위에, 임대조건은 이름이 같은(비슷한) 다른 모집단위에 붙었다.
- 동탄 모양: 같은 블록이 「A4-1블록」·「화성동탄2 A4-1블록」으로 쪼개지고 배정이 똑같다.

서버 컨테이너에 이 파일이 아직 없으면 표준 입력으로 넘겨 돌린다. 기본은 읽기만 한다.
  sudo docker exec -i -e PYTHONIOENCODING=utf-8 oinkoink-ai-worker \\
      python -I - NV-LH-2015122300020958-1 [--apply] < merge_split_units.py
"""

from __future__ import annotations

import argparse
import json
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.worker.unit_merge import merge_split_recruit_units

# 원문·설명 칸은 그대로 두고 객체 행만 고친다
_SOURCE_KEYS = frozenset({"notice_version", "document", "clause", "change_summary"})


@dataclass
class UnitMerge:
    """합친 결과. 합칠 것이 없으면 `result`는 None이다."""

    result: ExtractionResult | None
    marks: list[str] = field(default_factory=list)
    before: dict[str, int] = field(default_factory=dict)
    after: dict[str, int] = field(default_factory=dict)

    def to_report(self) -> dict[str, Any]:
        return {
            "marks": self.marks,
            **{f"{key}_before": value for key, value in self.before.items()},
            **{f"{key}_after": value for key, value in self.after.items()},
        }


def merge_split_units(result: ExtractionResult, *, revision: int) -> UnitMerge:
    """갈라진 모집단위를 합친 다음 차수(`revision`)를 돌려준다."""
    dumped = result.model_dump(mode="json", by_alias=True)
    if dumped.get("change_summary"):
        raise ValueError("정정 요약이 있는 공고 버전은 합치지 않는다")
    merged = merge_split_recruit_units(
        result.recruit_unit,
        result.supply_allocation,
        result.rent_condition,
        keep_unit_ids={h.recruit_unit_id for h in result.house},
    )
    merge = UnitMerge(result=None, marks=merged.marks, before=_count_rows(dumped))
    if not merged.marks:
        return merge
    data = result.model_copy(
        update={
            "recruit_unit": merged.recruit_units,
            "supply_allocation": merged.supply_allocations,
            "rent_condition": merged.rent_conditions,
        }
    ).model_dump(mode="json", by_alias=True)
    for key, rows in data.items():
        if key in _SOURCE_KEYS or not isinstance(rows, list):
            continue
        for row in rows:
            if isinstance(row, dict) and "rule_revision" in row:
                row["rule_revision"] = revision
    data["notice_version"] = [{**dumped["notice_version"][0], "rule_revision": revision}]
    merge.after = _count_rows(data)
    merge.result = ExtractionResult.model_validate(data)
    return merge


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
    from oinkoink_ai.store.complex_links import save_complex_links
    from oinkoink_ai.store.db import open_connection
    from oinkoink_ai.store.notice_store import (
        get_extraction_result,
        get_latest_rule_revision,
        save_notice_revision,
    )

    parser = argparse.ArgumentParser(description="갈라진 모집단위를 합친 차수 만들기(772·782)")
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
            if saved.published:  # 새 차수의 모집단위로 단지 연결을 다시 건다(784)
                save_complex_links(conn, version_id)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
