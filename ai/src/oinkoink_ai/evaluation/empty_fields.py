"""화면·판정이 읽는 추출 칸의 빈 칸 보고(493). LLM·DB 없이 추출 결과 JSON만 읽는다.

    cd ai
    uv run python -m oinkoink_ai.evaluation.empty_fields <extraction-result.json> ... > 보고.md

`READ_FIELDS`는 BE SQL·판정 엔진·FE-BE API 명세에서 실제로 읽는 칸이다(11/06 develop 기준).
원문 신호(`SIGNALS`)가 있는데 칸이 비면 「확인」으로 표시한다. 신호는 원문에 값이 있을 수 있다는
뜻일 뿐이라, 「원래 없음」과 「놓침」은 사람이 원문과 대조해 나눈다.
"""

from __future__ import annotations

import json
import re
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

# 객체.칸 → 읽는 곳
READ_FIELDS: dict[str, str] = {
    "notice_version.schedule_pattern": "BE 중복신청 대조(188)",
    "recruit_group.total_units": "BE 공고 카드·상세 「총 n호」",
    "recruit_unit.sido": "DB 지역 연결(지역 필터), 판정 근무지",
    "recruit_unit.sigungu": "DB 지역 연결(지역 필터), 판정 근무지",
    "rent_condition.deposit": "BE 임대조건 표",
    "rent_condition.monthly_rent": "BE 임대조건 표",
    "rent_condition.exclusive_area_m2": "BE 임대조건 표",
    "rent_condition.house_type": "BE 임대조건 표",
    "rent_condition.lease_term": "BE 임대조건 표",
    "rent_condition.market_rate_ratio": "BE 임대조건 표·공고 목록",
    "schedule_item.starts_at": "BE 일정·다음 일정",
    "schedule_item.ends_at": "BE 일정·다음 일정",
    "selection_method.tie_breaker": "BE 공고 상세 선정방식",
    "selection_method.waitlist_validity": "BE 공고 상세, 중복신청 대조",
    "selection_method.points_max": "판정 가점",
    "supply_allocation.allocation_group_id": "BE 공급 호수 합",
    "apply_track.type_condition": "판정 신청 경로 자격",
    "duplicate_restriction.release_events": "BE 중복신청 대조",
}

# 객체.칸 → 원문에 그 값이 있을 수 있다는 신호
SIGNALS: dict[str, re.Pattern[str]] = {
    "recruit_group.total_units": re.compile(r"(공급|모집)\s*호\s*수|총\s*\d[\d,]*\s*호"),
    "recruit_unit.sido": re.compile(r"(단지|건설)\s*위\s*치|소\s*재\s*지"),
    "recruit_unit.sigungu": re.compile(r"(단지|건설)\s*위\s*치|소\s*재\s*지"),
    "rent_condition.deposit": re.compile(r"임대\s*보증금"),
    "rent_condition.monthly_rent": re.compile(r"월\s*임대료"),
    "rent_condition.exclusive_area_m2": re.compile(r"전용\s*면적"),
    "rent_condition.house_type": re.compile(r"주택\s*형|형\s*별"),
    "rent_condition.lease_term": re.compile(r"임대\s*기간|계약\s*기간"),
    "rent_condition.market_rate_ratio": re.compile(r"시세\s*(의\s*)?\d+\s*%"),
    "selection_method.tie_breaker": re.compile(r"동\s*점|동\s*순위"),
    "selection_method.waitlist_validity": re.compile(r"예비\s*입주자.{0,20}(유효|유지)\s*기간"),
    "selection_method.points_max": re.compile(r"배\s*점|가\s*점"),
}


@dataclass(frozen=True)
class EmptyCount:
    notice: str
    field: str
    empty: int
    total: int
    has_signal: bool


def list_empty_counts(result: dict[str, Any], notice: str) -> list[EmptyCount]:
    """추출 결과 하나에서 `READ_FIELDS` 칸의 빈 수. 행이 없는 객체는 세지 않는다."""
    text = "\n".join(clause.get("text", "") for clause in result.get("clause", []))
    counts = []
    for name in READ_FIELDS:
        obj, key = name.split(".")
        rows = result.get(obj) or []
        if not rows:
            continue
        empty = sum(_is_empty(row.get(key)) for row in rows)
        signal = SIGNALS.get(name)
        has_signal = bool(signal and signal.search(text))
        counts.append(EmptyCount(notice, name, empty, len(rows), has_signal))
    return counts


def build_report(counts: Sequence[EmptyCount]) -> str:
    """칸마다 한 줄. 빈 칸이 있는 공고만 적고, 신호가 있으면 「확인」을 붙인다."""
    lines = ["| 칸 | 읽는 곳 | 빈 수 | 공고(빈 수/행 수) |", "| --- | --- | --- | --- |"]
    for name, reader in READ_FIELDS.items():
        rows = [c for c in counts if c.field == name]
        empty, total = sum(c.empty for c in rows), sum(c.total for c in rows)
        notices = ", ".join(
            f"{c.notice} {c.empty}/{c.total}" + (" 확인" if c.has_signal else "")
            for c in rows
            if c.empty
        )
        lines.append(f"| `{name}` | {reader} | {empty}/{total} | {notices or '-'} |")
    return "\n".join(lines) + "\n"


def _is_empty(value: Any) -> bool:
    return value is None or value == "" or value == [] or value == {}


def main(argv: list[str] | None = None) -> int:
    paths = [Path(p) for p in (argv if argv is not None else sys.argv[1:])]
    counts = []
    for path in paths:
        result = json.loads(path.read_text(encoding="utf-8"))
        counts += list_empty_counts(result, path.parent.parent.name or path.stem)
    sys.stdout.buffer.write(
        build_report(counts).encode("utf-8")
    )  # Windows 콘솔 코드페이지를 피한다
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
