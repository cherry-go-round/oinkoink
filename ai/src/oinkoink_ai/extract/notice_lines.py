"""공고문 줄 → 총 호수·시세 비율(496). LLM 없이 원문 줄을 읽는다.

LLM에게 묻지 않는 칸(총 호수)이나 임대조건 표가 아닌 줄에 있는 값(시세 비율)을 채운다.

- 총 호수: 「공급대상 주택 : 총 23호」「공급현황 : 총 1,484호」「공급호수 : 7,000호」처럼 공급
  표시 뒤의 값만 읽는다. 「총 n호」만으로는 단지 표의 「2개동 총746호」(단지 전체 호수)까지
  잡힌다. 공고문의 표가 아닌 조항만 보고, 값이 하나로 정해지고 모집군이 하나이고 비어 있을 때만
  넣는다.
- 시세 비율: 공고문 전체(표 포함)의 「시세(의) n%」가 한 값뿐일 때만 비어 있는 임대조건에
  넣는다. 값이 둘 이상(제주 40%·50%)이거나 「시세 60~80%」처럼 범위면 넣지 않는다.
- 이미 있는 값은 바꾸지 않는다. 못 정하면 비워 두고 표시를 남긴다.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass, field

from oinkoink_ai.extract.bundles import SourceDocument
from oinkoink_ai.schema.codes import DocumentKind, LocatorKind
from oinkoink_ai.schema.models import MarketRateRatio, RecruitGroup, RentCondition

_TOTAL_UNITS = re.compile(
    r"(?:공급\s*대상\s*주택|공급\s*현황|공급\s*호\s*수|모집\s*호\s*수)\s*[:：]\s*(?:총\s*)?(\d[\d,]*)\s*호"
)
_MARKET_RATE = re.compile(r"시세\s*(?:의\s*)?(\d{1,3})\s*%")
_MARKET_RANGE = re.compile(r"시세\s*(?:의\s*)?\d{1,3}\s*%?\s*[~∼～-]\s*\d{1,3}\s*%")


@dataclass
class NoticeLineValues:
    rent_conditions: list[RentCondition]
    recruit_groups: list[RecruitGroup]
    marks: list[str] = field(default_factory=list)


def set_notice_line_values(
    sources: Sequence[SourceDocument],
    rent_conditions: Sequence[RentCondition],
    recruit_groups: Sequence[RecruitGroup],
) -> NoticeLineValues:
    notices = [s for s in sources if s.document_kind == DocumentKind.NOTICE]
    result = NoticeLineValues(list(rent_conditions), list(recruit_groups))
    result.recruit_groups = _set_total_units(notices, result)
    result.rent_conditions = _set_market_rate(notices, result)
    return result


def _set_total_units(notices: list[SourceDocument], result: NoticeLineValues) -> list[RecruitGroup]:
    groups = result.recruit_groups
    found: dict[int, list[str]] = {}  # 호수 → 근거 조항
    for source in notices:
        for clause in source.clauses:
            if clause.locator_kind != LocatorKind.PDF_BLOCK or _is_table(source, clause.clause_id):
                continue
            for match in _TOTAL_UNITS.finditer(clause.text):
                found.setdefault(int(match.group(1).replace(",", "")), []).append(clause.clause_id)
    if not found or len(groups) != 1:
        return groups
    if len(found) > 1:
        result.marks.append(f"P6b 총 호수 여럿: {sorted(found)}")
        return groups
    total, clause_ids = next(iter(found.items()))
    group = groups[0]
    if group.total_units is not None:
        if group.total_units != total:
            result.marks.append(f"P6b 총 호수 다름: 표 {group.total_units}, 원문 줄 {total}")
        return groups
    if total <= 0:
        return groups
    evidence = list(dict.fromkeys([*group.evidence_clause_ids, *clause_ids]))
    return [group.model_copy(update={"total_units": total, "evidence_clause_ids": evidence})]


def _set_market_rate(
    notices: list[SourceDocument], result: NoticeLineValues
) -> list[RentCondition]:
    rents = result.rent_conditions
    if not rents or all(r.market_rate_ratio is not None for r in rents):
        return rents
    found: dict[int, tuple[str, list[str]]] = {}  # 비율 → (원문 구절, 근거 조항)
    has_range = False
    for source in notices:
        for clause in source.clauses:
            if _MARKET_RANGE.search(clause.text):
                has_range = True
            for match in _MARKET_RATE.finditer(clause.text):
                phrase, ids = found.setdefault(int(match.group(1)), (match.group(0), []))
                ids.append(clause.clause_id)
    if not found:
        return rents
    if has_range or len(found) > 1:
        result.marks.append(f"P6b 시세 비율 여럿: {sorted(found)}{' 범위' if has_range else ''}")
        return rents
    percent, (phrase, clause_ids) = next(iter(found.items()))
    if not 0 < percent <= 100:
        return rents
    ratio = MarketRateRatio(min=percent / 100, max=percent / 100, source_text=phrase)
    known = {
        (r.market_rate_ratio.min, r.market_rate_ratio.max) for r in rents if r.market_rate_ratio
    }
    if known - {(ratio.min, ratio.max)}:  # LLM이 다른 비율을 넣은 행이 있다
        result.marks.append(f"P6b 시세 비율 다름: 원문 줄 {percent}%, 추출 {sorted(known)}")
        return rents
    filled = []
    for rent in rents:
        if rent.market_rate_ratio is not None:
            filled.append(rent)
            continue
        evidence = list(dict.fromkeys([*rent.evidence_clause_ids, *clause_ids]))
        filled.append(
            rent.model_copy(update={"market_rate_ratio": ratio, "evidence_clause_ids": evidence})
        )
    return filled


def _is_table(source: SourceDocument, clause_id: str) -> bool:
    extra = source.extras.get(clause_id)
    return extra is not None and extra.category == "table"
