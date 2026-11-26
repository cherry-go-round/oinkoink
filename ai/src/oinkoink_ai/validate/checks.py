"""재추출 대상 검사(P6 ①날짜 형식·③⑦⑧).

`create_bundle_validator(documents)`가 돌려주는 함수를 worker(229)·테스트가
226 `extract_rules(validate=...)`에 넘긴다. 실패가 있으면 그 묶음만 1회 재추출한다.
- ③ 숫자·날짜가 근거 원문에 없음 → NO_EVIDENCE. 날짜 const가 ISO 형식이 아님 → SCHEMA_INVALID
- 기간 「N년·N개월 이내」를 `<=`·`between`으로 씀(생년월일 밖 날짜의 기간) → SCHEMA_INVALID(-308)
- 서류 자가 확인이 배점을 받을지 물음 → SCHEMA_INVALID(사용자가 고르지 않는다, -398)
- ⑦ 본문 조항·항목을 근거로 쓴 객체도 unextracted 기록도 없음 → NOT_COVERED(사유 코드 아님)
- ⑧ 계층 묶음인데 규칙의 신청 경로 표기가 다른 계층 → OUT_OF_SCOPE(사유 코드 아님)
- 세대범위 구성원이 HOUSEHOLD_MEMBER뿐(본인 없음) → HOUSEHOLD_ONLY(사유 코드 아님)
- 주어·출처가 무주택세대구성원인데 본인 주택 칸만 봄 → SCHEMA_INVALID(871)
재추출 뒤에도 남은 것의 처리는 `finalize.validate_bundle_extraction`이 한다.
"""

import re
from collections.abc import Iterable, Iterator, Mapping, Sequence
from typing import Any

from oinkoink_ai.extract.bundles import Bundle, SourceDocument
from oinkoink_ai.extract.columns import DISQUALIFICATION_COLUMNS
from oinkoink_ai.extract.convert import BUNDLE_TARGET, ConvertedBundle, ObjectFailure
from oinkoink_ai.extract.convert_data import ConvertedData
from oinkoink_ai.extract.convert_docs import ConvertedDocs
from oinkoink_ai.extract.rules import DataValidator, DocValidator, Validator
from oinkoink_ai.parse.document import ClauseExtra
from oinkoink_ai.reference.urban_income import find_data_year, list_reference_amounts
from oinkoink_ai.schema.codes import (
    ConversionLimitKind,
    FailureReason,
    LocatorKind,
    LookupTableOrigin,
    MemberRelation,
)
from oinkoink_ai.schema.models import Clause, LookupTable, Rule, SupplyAllocation
from oinkoink_ai.validate.numbers import (
    SKIP_NUMBERS,
    find_unit_note,
    is_date_like,
    is_iso_date,
    list_const_numbers,
    list_const_strings,
    list_source_dates,
    list_source_month_days,
    list_source_numbers,
)
from oinkoink_ai.validate.shapes import is_unsupported_without_placeholder

NOT_COVERED = "NOT_COVERED"
OUT_OF_SCOPE = "OUT_OF_SCOPE"
MISSING_SUPPLY = "MISSING_SUPPLY"
HOUSEHOLD_ONLY = "HOUSEHOLD_ONLY"
# 모집단위 이름이 단지명 칸 둘 이상·주소 문장(863, 재추출 지시만)
UNIT_NAME_MIXED = "UNIT_NAME_MIXED"
# 표 행의 단지명 칸 머리글(863). 「주택명」은 매입임대 「주택관리번호」 칸이라 보지 않는다
_COMPLEX_NAME_HEADER = re.compile(r"^(?:단지명?|단지\(블록\))$")
# 도로명·지번 주소 꼴 이름(「경기도 안산시 단원구 화정로 9번길 …」, 「… 727번지」)
_ADDRESS_NAME = re.compile(r"[가-힣0-9](?:로|길)\s*\d|\d+\s*번지")
_BLANK = re.compile(r"\s+")
# 배정 합이 공고 합계보다 큼(864, 재추출 지시만). SH 동작 「3개소 총 7세대」에 단지 「전체」 줄과
# 호별 줄을 둘 다 배정해 합이 14였다
ALLOCATION_OVER_TOTAL = "ALLOCATION_OVER_TOTAL"
# 세대 전체의 무주택을 뜻하는 주어·출처(871)
_HOUSEHOLD_HOUSE_LABEL = re.compile(r"무주택\s*세대\s*구성원|세대\s*구성원\s*(?:전원|모두)")
_TOTAL_SENTENCE = re.compile(r"총\s*(\d[\d,]*)\s*(?:호|세대)")
_TOTAL_CELL = frozenset({"합계", "총계", "계", "총합계"})
_INTEGER = re.compile(r"\d[\d,]*")
_MIN_COMPLEX_NAME = 3  # 이보다 짧은 칸 값(「A4」)은 이어 붙인 이름 판단에 쓰지 않는다
# 공급 호수 문장. "101동 1203호" 같은 주소는 앞에 총·공급·모집 낱말이 없어 걸리지 않는다
_SUPPLY_COUNT = re.compile(r"(?:총|공급|모집)[^\n\d]{0,15}\d[\d,]*\s*(?:호|세대)")
# 기간 「N년·N개월 이내」는 date_diff < N(만 N년이 되기 전)이다(-308). 나이는 생년월일에서 재고
# 「만 39세 이하」처럼 <=가 맞아서 기간 검사에서 뺀다
PERIOD_UNITS = ("years", "months")
AGE_FIELDS = ("birth_date",)
MIN_COVER_CHARS = 20  # 이보다 짧은 본문 조항("○ 일반공급" 같은 제목성 줄)은 빠뜨림 검사에서 뺀다
# 계층 이름 → 그 계층 안의 신청 경로 이름. 묶음 경로에 계층이 하나 있으면 다른 계층 이름만 단 규칙을
# 섞인 것으로 본다(PoC 154, SH B33 신혼부부 묶음의 대학생 배점 규칙)
TIERS = {
    "대학생": ("대학생", "취업준비생"),
    "청년": ("청년", "사회초년생"),
    "신혼부부": ("신혼부부", "한부모", "예비신혼"),
    "고령자": ("고령자",),
    "주거급여": ("주거급여",),
}


class ClauseIndex:
    """여러 문서의 조항을 id로 찾는다(검증용)."""

    def __init__(self, documents: Sequence[SourceDocument]):
        self.clauses: dict[str, Clause] = {}
        self.extras: dict[str, ClauseExtra] = {}
        self.children: dict[str, list[str]] = {}
        self.table_units: dict[str, int] = {}  # 표 조항 id → 바로 앞 "(단위 : 만원)" 조항의 배수
        for document in documents:
            before: Clause | None = None  # 문서 순서로 바로 앞 본문 조항
            for clause in document.clauses:
                self.clauses[clause.clause_id] = clause
                self.extras[clause.clause_id] = document.extras.get(clause.clause_id, ClauseExtra())
                if clause.parent_clause_id:
                    self.children.setdefault(clause.parent_clause_id, []).append(clause.clause_id)
                    continue
                unit = find_unit_note(before.text) if before else None
                is_table = clause.text.lstrip().startswith("|")
                if unit and is_table and before.section_path == clause.section_path:
                    self.table_units[clause.clause_id] = unit
                before = clause

    def list_clauses(
        self, clause_ids: Iterable[str], *, with_children: bool = False
    ) -> list[Clause]:
        found: list[Clause] = []
        for clause_id in dict.fromkeys(clause_ids):
            ids = [clause_id, *self.children.get(clause_id, [])] if with_children else [clause_id]
            found += [self.clauses[i] for i in ids if i in self.clauses]
        return found

    def list_rows(self, clause_id: str) -> list[str]:
        return [
            i
            for i in self.children.get(clause_id, [])
            if self.clauses[i].locator_kind == LocatorKind.PDF_TABLE_ROW
        ]

    def list_cover_targets(self, bundle: Bundle) -> list[tuple[str, list[str]]]:
        """빠뜨림 검사 대상: (대상 id, 덮였다고 볼 id들).

        재분할된 블록은 항목마다, 표는 블록 1개(블록이나 행 중 하나가 쓰이면 덮임)다.
        """
        targets: list[tuple[str, list[str]]] = []
        for clause_id in bundle.clause_ids:
            extra = self.extras.get(clause_id, ClauseExtra())
            if extra.is_heading or extra.is_page_furniture:
                continue
            rows = self.list_rows(clause_id)
            items = [i for i in self.children.get(clause_id, []) if i not in rows]
            if items:
                targets += [(item, [item]) for item in items]
            elif len(self.clauses[clause_id].text.strip()) >= MIN_COVER_CHARS:
                targets.append((clause_id, [clause_id, *rows]))
        return targets


def create_bundle_validator(documents: Sequence[SourceDocument]) -> Validator:
    """묶음 검사 함수. 문서는 묶기(`build_bundles`)에 넣은 것과 같다(공고문 + Q&A·별표)."""
    index = ClauseIndex(documents)

    def validate(converted: ConvertedBundle, bundle: Bundle) -> list[ObjectFailure]:
        return [
            *validate_numbers(converted, index),
            *validate_coverage(converted, bundle, index),
            *validate_tiers(converted, bundle),
            *validate_household_scopes(converted),
            *validate_period_direction(converted),
            *validate_disqualification_mix(converted),
            *validate_sigungu_values(converted),
            *validate_household_house(converted),
            *validate_birth_date_compare(converted),
            *validate_member_branch_size(converted),
            *validate_unsupported_placeholder(converted),
        ]

    return validate


def create_data_validator(documents: Sequence[SourceDocument]) -> DataValidator:
    """데이터 묶음 검사 함수(230). 숫자·날짜 원문 대조만 한다(빠뜨림 검사는 하지 않는다)."""
    index = ClauseIndex(documents)

    complex_names = list_complex_names(index)
    totals = list_notice_totals(index)

    def validate(converted: ConvertedData, bundle: Bundle) -> list[ObjectFailure]:
        return [
            *validate_data_values(converted, index),
            *validate_supply_coverage(converted, bundle, index),
            *validate_unit_names(converted, complex_names),
            *validate_allocation_total(converted, totals),
        ]

    return validate


def create_doc_validator(documents: Sequence[SourceDocument]) -> DocValidator:
    """서류·전환 기준 묶음 검사 함수(286). 숫자 원문 대조만 한다."""
    index = ClauseIndex(documents)

    def validate(converted: ConvertedDocs, bundle: Bundle) -> list[ObjectFailure]:
        return validate_doc_values(converted, index)

    return validate


def validate_doc_values(converted: ConvertedDocs, index: ClauseIndex) -> list[ObjectFailure]:
    """③ 서류의 일수와 전환 기준의 이율·단위·한도·하한이 근거 원문의 숫자에 있는지.

    이율·비율은 소수로 저장하므로 원문 표기인 %로 바꿔 대조한다.
    """
    failures: list[ObjectFailure] = []
    for doc in converted.doc_requirements:
        window = doc.issue_window
        amounts = {
            "issue_window.days": window.days if window else None,
            "lead_time_days": doc.lead_time_days,
        }
        failures += _check_amounts(doc.doc_requirement_id, amounts, doc.evidence_clause_ids, index)
    for rule in converted.conversion_rules:
        limit = rule.limit
        amounts = {
            "annual_rate": _to_percent(rule.annual_rate),
            "step_amount": rule.step_amount,
            "rent_floor": rule.rent_floor,
        }
        if limit is not None and limit.kind == ConversionLimitKind.MONTHS_OF_RENT:
            amounts["limit"] = limit.value
        elif limit is not None and limit.kind != ConversionLimitKind.TABLE:
            amounts["limit"] = _to_percent(limit.value)
        failures += _check_amounts(
            rule.conversion_rule_id, amounts, rule.evidence_clause_ids, index
        )
    return failures


def _to_percent(value: float | None) -> float | None:
    return None if value is None else round(value * 100, 4)


def validate_supply_coverage(
    converted: ConvertedData, bundle: Bundle, index: ClauseIndex
) -> list[ObjectFailure]:
    """⑦ 묶음 본문에 공급 호수 문장("총 23호", "공급호수 1,484호")이 있는데 공급 배정이 하나도 없음.

    230 제주: 지시가 "표에 나온 것만"이라 GPT·Haiku가 문장 속 호수를 뽑지 않았다. 재추출 지시에만
    쓴다(MISSING_SUPPLY, 사유 코드 아님).
    """
    # 길어서 나눈 조각(B08-1)은 제목의 합계("임대 대상 : 1,330호")가 다른 조각 표의 합이라 안 본다.
    # 230 SH: B08-1(제목 한 줄)에 재추출을 시켜 없는 모집단위를 지어냈다
    if converted.supply_allocations or "-" in bundle.bundle_id:
        return []
    for clause in index.list_clauses(bundle.clause_ids, with_children=True):
        match = _SUPPLY_COUNT.search(clause.text)
        if match:
            detail = f"[{clause.clause_id}] '{match.group(0)}'가 있는데 공급 배정이 없음"
            return [ObjectFailure(BUNDLE_TARGET, MISSING_SUPPLY, detail)]
    return []


def list_notice_totals(index: ClauseIndex) -> list[int]:
    """공고의 합계 숫자(864): 「총 N호·N세대」 문장과 표의 「합계·계·총계」 행 숫자.

    표 합계 행에는 금액·면적도 있어 큰 수가 섞인다. 배정 합이 이 중 가장 큰 수보다 클 때만 쓰므로
    섞인 큰 수는 거절을 줄이는 쪽이다.
    """
    totals: list[int] = []
    for clause in index.clauses.values():
        totals += [_to_int(m.group(1)) for m in _TOTAL_SENTENCE.finditer(clause.text)]
        if clause.locator_kind != LocatorKind.PDF_TABLE_ROW:
            continue
        cells = [cell.partition(": ")[2] for cell in clause.text.split(" | ")]
        if any(_BLANK.sub("", c) in _TOTAL_CELL for c in cells):
            totals += [_to_int(m.group(0)) for c in cells for m in _INTEGER.finditer(c)]
    return totals


def sum_allocation_units(allocations: Sequence[SupplyAllocation]) -> int:
    """배정 호수의 합. 같은 `allocation_group_id`(경로마다 나눈 공통 배정)는 한 번만 센다(864)."""
    groups: dict[str, int] = {}
    total = 0
    for allocation in allocations:
        if allocation.allocation_group_id:
            groups[allocation.allocation_group_id] = allocation.units
        else:
            total += allocation.units
    return total + sum(groups.values())


def _to_int(text: str) -> int:
    return int(text.replace(",", ""))


def validate_allocation_total(
    converted: ConvertedData, totals: Sequence[int]
) -> list[ObjectFailure]:
    """⑨ 묶음의 배정 합이 공고의 가장 큰 합계보다 크다(864). 재추출 지시에만 쓴다.

    같은 `allocation_group_id`(경로마다 나눈 공통 배정)는 한 번만 센다. 합계가 없으면 보지 않는다.
    적게 뽑힌 경우는 보지 않는다(모집호수 일부만 적은 표가 많다).
    """
    if not converted.supply_allocations or not totals:
        return []
    total = sum_allocation_units(converted.supply_allocations)
    if total <= max(totals):
        return []
    detail = (
        f"공급 배정 호수의 합 {total}이 공고의 합계(가장 큰 값 {max(totals)})보다 큼."
        " 같은 호수를 단지 「전체」 줄과 호별·면적별 줄로 두 번 배정하지 않음"
    )
    return [ObjectFailure(BUNDLE_TARGET, ALLOCATION_OVER_TOTAL, detail)]


def list_complex_names(index: ClauseIndex) -> list[str]:
    """공고 표의 단지명 칸 값 중 다른 값을 품지 않은 것(공백 뺌, 863).

    한 칸에 여러 단지를 적은 일정표 칸(「장성영천2, 장성삼계, 장성수산」)은 다른 값을 품어서 빠진다.
    """
    values: set[str] = set()
    for clause in index.clauses.values():
        if clause.locator_kind != LocatorKind.PDF_TABLE_ROW:
            continue
        for cell in clause.text.split(" | "):
            header, sep, value = cell.partition(": ")
            name = _BLANK.sub("", value)
            if sep and _COMPLEX_NAME_HEADER.match(_BLANK.sub("", header)) and len(name) >= 2:
                values.add(name)
    return sorted(v for v in values if not any(o != v and contains_unit_name(v, o) for o in values))


def contains_unit_name(wider: str, inner: str) -> bool:
    """공백을 뺀 이름 `wider`가 이름 `inner`를 품는지(863).

    `inner`가 숫자로 끝나면 바로 뒤가 숫자인 자리는 다른 이름이다(「대전도안1단지」 ⊄
    「대전도안10단지」). `inner`가 짧으면(「A4」) 품지 않은 것으로 본다.
    """
    if len(inner) < _MIN_COMPLEX_NAME:
        return False
    start = wider.find(inner)
    while start >= 0:
        after = wider[start + len(inner) : start + len(inner) + 1]
        if not (inner[-1].isdigit() and after.isdigit()):
            return True
        start = wider.find(inner, start + 1)
    return False


def validate_unit_names(
    converted: ConvertedData, complex_names: Sequence[str]
) -> list[ObjectFailure]:
    """⑧ 모집단위 이름이 단지명 칸 값 둘 이상을 이어 붙였거나 주소 문장이다(863).

    재추출 지시에만 쓴다(UNIT_NAME_MIXED). 단지명 칸이 없는 공고(매입임대 지역 묶음, SH 동 이름
    주택)는 보지 않는다. 장성 「장성영천2 장성삼계, 장성수산」, 순천 「순천가곡 순천아이탑빌 …」.
    """
    if not complex_names:
        return []
    failures: list[ObjectFailure] = []
    for unit in converted.recruit_units:
        name = _BLANK.sub("", unit.name)
        inner = [v for v in complex_names if contains_unit_name(name, v)]
        key = converted.keys.get(unit.recruit_unit_id, unit.recruit_unit_id)
        if len(inner) >= 2:
            listed = ", ".join(f"'{v}'" for v in inner[:3])
            detail = (
                f"모집단위 이름 '{unit.name}'에 단지명 {listed}이 함께 들어 있음."
                " 단지마다 모집단위를 따로 내고 이름은 표의 단지명 칸 하나를 그대로 씀"
            )
            failures.append(ObjectFailure(key, UNIT_NAME_MIXED, detail))
        elif not inner and _ADDRESS_NAME.search(unit.name):
            detail = (
                f"모집단위 이름 '{unit.name}'이 주소 문장임. 이름은 표의 단지명 칸 값"
                f"({', '.join(complex_names[:5])} 중)을 그대로 씀"
            )
            failures.append(ObjectFailure(key, UNIT_NAME_MIXED, detail))
    return failures


def validate_data_values(converted: ConvertedData, index: ClauseIndex) -> list[ObjectFailure]:
    """③ 임대조건 금액·공급 호수가 근거 원문의 숫자에 있는지, 일정의 월·일이 원문에 있는지.

    연도는 원문에 없는 일이 많아(일정표 "10.14(수)") 보지 않는다.
    """
    failures: list[ObjectFailure] = []
    for rent in converted.rent_conditions:
        breakdown = rent.deposit_breakdown
        amounts = {
            "deposit": rent.deposit,
            "monthly_rent": rent.monthly_rent,
            "down_payment": breakdown.down_payment if breakdown else None,
            "balance": breakdown.balance if breakdown else None,
            "max_conversion_deposit": rent.max_conversion_deposit,
            "max_conversion_rent": rent.max_conversion_rent,
            "min_conversion_deposit": rent.min_conversion_deposit,
            "min_conversion_rent": rent.min_conversion_rent,
        }
        key = converted.keys.get(rent.rent_condition_id, rent.rent_condition_id)
        failures += _check_amounts(key, amounts, rent.evidence_clause_ids, index)
    for allocation in converted.supply_allocations:
        amounts = {"units": allocation.units, "waitlist_units": allocation.waitlist_units}
        key = converted.keys.get(allocation.supply_allocation_id, allocation.supply_allocation_id)
        failures += _check_amounts(key, amounts, allocation.evidence_clause_ids, index)
    for item in converted.schedule_items:
        allowed = list_source_month_days(
            index.list_clauses(item.evidence_clause_ids, with_children=True)
        )
        key = converted.keys.get(item.schedule_item_id, item.schedule_item_id)
        for name in ("starts_at", "ends_at"):
            value = getattr(item, name)
            if value is not None and (value.month, value.day) not in allowed:
                detail = f"{name} {value.isoformat()}의 월·일이 근거 원문에 없음"
                failures.append(ObjectFailure(key, FailureReason.NO_EVIDENCE, detail))
    return failures


def _check_amounts(
    key: str, amounts: dict[str, int | float | None], evidence: list[str], index: ClauseIndex
) -> list[ObjectFailure]:
    clauses = index.list_clauses(evidence, with_children=True)
    allowed = list_source_numbers(clauses, index.table_units)
    return [
        ObjectFailure(key, FailureReason.NO_EVIDENCE, f"{name} {value}이 근거 원문에 없음")
        for name, value in amounts.items()
        if value is not None and value not in SKIP_NUMBERS and float(value) not in allowed
    ]


def validate_numbers(converted: ConvertedBundle, index: ClauseIndex) -> list[ObjectFailure]:
    """③ 규칙 조건식·기준일의 숫자·날짜, 값참조표 칸 값이 근거 원문에 있는지."""
    scope_evidence = {
        s.household_scope_id: s.evidence_clause_ids for s in converted.household_scopes
    }
    failures: list[ObjectFailure] = []
    for rule in converted.rules:
        key = converted.keys.get(rule.rule_id, rule.rule_id)
        evidence = [*rule.evidence_clause_ids, *scope_evidence.get(rule.household_scope_id, [])]
        clauses = index.list_clauses(evidence)
        failures += _check_rule_values(key, rule, clauses, index.table_units)
    for table in converted.lookup_tables:
        key = converted.keys.get(table.lookup_table_id, table.lookup_table_id)
        failures += _check_table_cells(key, table, index)
    return failures


def validate_coverage(
    converted: ConvertedBundle, bundle: Bundle, index: ClauseIndex
) -> list[ObjectFailure]:
    """⑦ 본문 조항·항목마다 근거로 쓴 객체나 unextracted 기록이 있어야 한다.

    규칙을 빠뜨리면 그 조건 없이 '지원 가능'이 날 수 있어서 따로 본다.
    """
    used = list_used_clause_ids(
        converted.rules, converted.lookup_tables, converted.household_scopes
    )
    mentioned = "\n".join(converted.unextracted)
    failures = []
    for target, cover_ids in index.list_cover_targets(bundle):
        if any(i in used or i in mentioned for i in cover_ids):
            continue
        text = index.clauses[target].text.strip()[:60]
        failures.append(
            ObjectFailure(
                target,
                NOT_COVERED,
                f"이 조항을 근거로 쓴 규칙·세대범위·값참조표도 unextracted 기록도 없음: {text}",
            )
        )
    return failures


def validate_tiers(converted: ConvertedBundle, bundle: Bundle) -> list[ObjectFailure]:
    """⑧ 계층 묶음에 다른 계층 규칙이 섞였는지. 공통 절(계층 없는 묶음)은 보지 않는다."""
    path = " ".join(bundle.section_path)
    mine = [tier for tier in TIERS if tier in path]
    if len(mine) != 1:
        return []
    own = TIERS[mine[0]]
    others = [name for tier, names in TIERS.items() if tier != mine[0] for name in names]
    failures = []
    for rule in converted.rules:
        label = converted.track_labels.get(rule.rule_id, "")
        if any(n in label for n in others) and not any(n in label for n in own):
            key = converted.keys.get(rule.rule_id, rule.rule_id)
            detail = f"묶음은 {mine[0]} 계층인데 신청 경로가 '{label}'. 이 묶음 계층 규칙만 뽑는다"
            failures.append(ObjectFailure(key, OUT_OF_SCOPE, detail))
    return failures


def validate_household_scopes(converted: ConvertedBundle) -> list[ObjectFailure]:
    """세대범위 구성원이 HOUSEHOLD_MEMBER뿐이면 관계를 나눠 다시 쓰게 한다(304).

    엔진은 관계 글자를 그대로 맞춰 본인·배우자 값이 빠진다. 원문이 정말 "본인을 뺀 세대원"일 수
    있어 재추출 지시에만 쓰고, 재추출 뒤에도 남으면 그대로 둔다.
    """
    failures = []
    for scope in converted.household_scopes:
        if {member.relation for member in scope.members} == {MemberRelation.HOUSEHOLD_MEMBER}:
            key = converted.keys.get(scope.household_scope_id, scope.household_scope_id)
            detail = (
                "구성원이 HOUSEHOLD_MEMBER뿐이다. 공고 정의의 관계(SELF·SPOUSE·PARENT·CHILD 등)를 "
                "하나씩 적는다. 원문이 본인을 뺀 세대원이면 그대로 둔다"
            )
            failures.append(ObjectFailure(key, HOUSEHOLD_ONLY, detail))
    return failures


def validate_period_direction(converted: ConvertedBundle) -> list[ObjectFailure]:
    """기간 「N년·N개월 이내」를 만 N년 되는 날까지 통과시키게 쓴 규칙(-308).

    `date_diff`(years·months)를 `<=`로 비교하거나 `between`으로 위 끝을 포함하면, 공고 예시
    「2019.4.22. 이후 혼인」(공고일 2026.4.21)과 달리 정확히 7년인 날도 통과한다(평가셋 LDJ-05).
    생년월일에서 잰 나이는 뺀다. 원문이 정말 「N년 이하」라 재추출 뒤에도 남으면 UNRESOLVED가 되어
    엔진이 「지원 가능」을 내지 않는다.
    """
    failures = []
    detail = (
        "기간 「N년·N개월 이내」는 date_diff < N으로 쓴다(만 N년이 되기 전). "
        "<=·between이면 만 N년이 되는 날도 통과한다. "
        "「N년 이상 M년 이내」는 >= N과 < M을 all로 묶는다"
    )
    for rule in converted.rules:
        dumped = rule.model_dump(mode="json", by_alias=True)
        if any(_is_inclusive_period(node) for node in _iter_nodes(dumped["condition"])):
            key = converted.keys.get(rule.rule_id, rule.rule_id)
            failures.append(ObjectFailure(key, FailureReason.SCHEMA_INVALID, detail))
    return failures


def validate_disqualification_mix(converted: ConvertedBundle) -> list[ObjectFailure]:
    """결격 칸과 다른 칸을 한 규칙에 섞었는지(-392). 결격 칸은 판정에서 빠지므로 규칙을 나눈다."""
    failures = []
    for rule in converted.rules:
        condition = rule.model_dump(mode="json", by_alias=True)["condition"]
        names = {n["user"] for n in _iter_nodes(condition) if isinstance(n.get("user"), str)}
        found = names & DISQUALIFICATION_COLUMNS
        others = names - DISQUALIFICATION_COLUMNS
        if found and others:
            key = converted.keys.get(rule.rule_id, rule.rule_id)
            detail = f"결격 칸 {sorted(found)}과 다른 칸 {sorted(others)}이 섞임. 규칙을 나눈다"
            failures.append(ObjectFailure(key, FailureReason.SCHEMA_INVALID, detail))
    return failures


def validate_sigungu_values(converted: ConvertedBundle) -> list[ObjectFailure]:
    """시·군·구 칸을 시·도 이름만으로 비교한 규칙(501 정선 B16 `spouse_residence_sigungu ==
    "강원특별자치도"`). 사용자 값은 「강원특별자치도 정선군」이라 맞는 사람이 없다.

    재추출 뒤에도 남으면 UNRESOLVED가 되어 엔진이 「지원 가능」을 내지 않는다.
    """
    detail = (
        "시·군·구 칸(…_sigungu) 값은 「강원특별자치도 정선군」처럼 시·도를 붙인 시·군·구다. "
        "시·도 조건은 시·도 칸(residence_sido·workplace_sido·spouse_residence_sido·"
        "spouse_workplace_sido)으로 쓴다"
    )
    failures = []
    for rule in converted.rules:
        condition = rule.model_dump(mode="json", by_alias=True)["condition"]
        if any(_has_bare_sido_value(node) for node in _iter_nodes(condition)):
            key = converted.keys.get(rule.rule_id, rule.rule_id)
            failures.append(ObjectFailure(key, FailureReason.SCHEMA_INVALID, detail))
    return failures


def validate_household_house(converted: ConvertedBundle) -> list[ObjectFailure]:
    """주어·출처가 「무주택세대구성원」인데 본인 주택 칸(`user owns_house`)만 보는 규칙(871).

    21077 B01-01(「입주자격: 공고일 기준 무주택세대구성원만 신청 가능」)이 세대범위 없이 본인 칸만
    봐서, 세대 분리 배우자가 주택을 가진 사람도 「지원 가능」이었다. 주어·출처에 「본인」이 있으면
    (「청년은 신청자 본인만 검증」) 원문대로라 보지 않는다. 재추출 뒤에도 남으면 UNRESOLVED가 되어
    엔진이 「지원 가능」을 내지 않는다.
    """
    detail = (
        "무주택세대구성원·세대구성원 전원 무주택은 세대범위로 쓴다"
        '({"quantify": "all", "scope": <세대범위>, "where": member owns_house == false}). '
        "원문이 신청자 본인만 보면 주어(subject_label)에 본인을 적는다"
    )
    failures = []
    for rule in converted.rules:
        labels = f"{rule.subject_label or ''} {rule.source_label or ''}"
        if not _HOUSEHOLD_HOUSE_LABEL.search(labels) or "본인" in labels:
            continue
        condition = rule.model_dump(mode="json", by_alias=True)["condition"]
        nodes = list(_iter_nodes(condition))
        if any(n.get("user") == "owns_house" for n in nodes) and not any(
            n.get("member") == "owns_house" for n in nodes
        ):
            key = converted.keys.get(rule.rule_id, rule.rule_id)
            failures.append(ObjectFailure(key, FailureReason.SCHEMA_INVALID, detail))
    return failures


def validate_unsupported_placeholder(converted: ConvertedBundle) -> list[ObjectFailure]:
    """미등록 규칙이 아는 칸만 쓰고 칸 없는 요건을 뺀 것(-500, `unsupported_without_placeholder`).

    표현되는 요건만 쓰면 엔진이 아는 조건으로 거르지 못해 늘 확인 필요다(-639). 재추출 지시로
    자리표시를 받는다. 재추출 뒤에도 남으면 지금처럼 확인 필요다.
    """
    detail = (
        "미등록(UNSUPPORTED) 규칙은 원문 요건 모양(all·any)을 그대로 쓰고, 컬럼이 없는 요건 자리에 "
        '{"cmp": "==", "left": {"user": "NO_COLUMN|<원문 요건 짧게>"}, '
        '"right": {"const": true}} 를 둔다. '
        "표현되는 요건만 남기지 않는다"
    )
    return [
        ObjectFailure(
            converted.keys.get(rule.rule_id, rule.rule_id), FailureReason.SCHEMA_INVALID, detail
        )
        for rule in converted.rules
        if is_unsupported_without_placeholder(rule)
    ]


def validate_birth_date_compare(converted: ConvertedBundle) -> list[ObjectFailure]:
    """신청자 생년월일을 날짜 상수와 한쪽으로 비교한 규칙(524 김제 B01 `날짜 <= birth_date`).

    「1966.09.07. 이전 출생」(60세 이상)을 이후 출생으로 뒤집어 쓰기 쉽다. 나이는 date_diff로
    쓰게 재추출한다. 세대원 생년월일(출생자녀 「2023.3.28 이후 출생」 등)은 날짜 비교가 맞아 뺀다.
    재추출 뒤에도 남으면 UNRESOLVED가 되어 엔진이 「지원 가능」을 내지 않는다.
    """
    detail = (
        "신청자 나이 요건은 생년월일을 날짜와 비교하지 않고 "
        "date_diff(birth_date → 기준일, years)로 쓴다. 「1966.09.07. 이전 출생」 → 만 60세 이상"
    )
    failures = []
    for rule in converted.rules:
        condition = rule.model_dump(mode="json", by_alias=True)["condition"]
        if any(_compares_birth_date(node) for node in _iter_nodes(condition)):
            key = converted.keys.get(rule.rule_id, rule.rule_id)
            failures.append(ObjectFailure(key, FailureReason.SCHEMA_INVALID, detail))
    return failures


def validate_member_branch_size(converted: ConvertedBundle) -> list[ObjectFailure]:
    """세대원 갈래(`is_household_head == false`)가 기준표를 세대 가구원수로 찾는 규칙(524 정선 B10·
    SH B20). 「신청자가 세대원인 경우 신청자 본인 기준」이면 가구원수는 1이다. 세대 인원으로
    찾으면 같은 등본 부모 수만큼 기준이 올라가거나 표에 없는 칸이 되어 판정 불가가 된다.
    """
    detail = (
        "세대원 갈래(is_household_head == false)는 본인 기준이라 기준표 가구원수 키를 "
        '{"const": 1}로 쓴다. 세대범위 household_size를 쓰지 않는다'
    )
    failures = []
    for rule in converted.rules:
        condition = rule.model_dump(mode="json", by_alias=True)["condition"]
        if any(_is_member_branch_with_size(node) for node in _iter_nodes(condition)):
            key = converted.keys.get(rule.rule_id, rule.rule_id)
            failures.append(ObjectFailure(key, FailureReason.SCHEMA_INVALID, detail))
    return failures


def _is_member_branch_with_size(node: dict[str, Any]) -> bool:
    """`all` 안에 `is_household_head == false`와 `derived household_size`가 함께 있는지."""
    parts = node.get("all")
    if not isinstance(parts, list):
        return False
    member_branch = any(
        isinstance(p, dict)
        and p.get("cmp") == "=="
        and (p.get("left") or {}).get("user") == "is_household_head"
        and (p.get("right") or {}).get("const") is False
        for p in parts
    )
    return member_branch and any(n.get("derived") == "household_size" for n in _iter_nodes(parts))


def _compares_birth_date(node: dict[str, Any]) -> bool:
    """`cmp`가 신청자 birth_date를 날짜 상수와 한쪽으로 비교하는지. 「1986.10.03.~2007.10.02. 출생」
    같은 `between`은 양 끝이 원문 그대로라 방향을 틀릴 수 없어 뺀다(제주 B04)."""
    if not node.get("cmp"):
        return False
    operands = [node.get("left"), node.get("right")]
    has_birth = any(isinstance(o, dict) and o.get("user") == "birth_date" for o in operands)
    has_date = any(
        isinstance(o, dict) and isinstance(o.get("const"), str) and is_iso_date(o["const"])
        for o in operands
    )
    return has_birth and has_date


def _has_bare_sido_value(node: dict[str, Any]) -> bool:
    """`in`·`cmp`가 _sigungu 칸을 띄어쓰기 없는 값(시·도 이름)과 비교하는지."""
    if isinstance(node.get("in"), dict) and str(node["in"].get("user", "")).endswith("_sigungu"):
        values = node.get("set") or []
    elif node.get("cmp") and str((node.get("left") or {}).get("user", "")).endswith("_sigungu"):
        values = [(node.get("right") or {}).get("const")]
    else:
        return False
    return any(isinstance(v, str) and v.strip() and " " not in v.strip() for v in values)


def _iter_nodes(tree: Any) -> Iterator[dict[str, Any]]:
    if isinstance(tree, dict):
        yield tree
        for value in tree.values():
            yield from _iter_nodes(value)
    elif isinstance(tree, list):
        for value in tree:
            yield from _iter_nodes(value)


def _is_inclusive_period(node: dict[str, Any]) -> bool:
    match node:
        case {"cmp": "<=", "left": left}:
            return _is_period(left)
        case {"cmp": ">=", "right": right}:
            return _is_period(right)
        case {"between": target}:
            return _is_period(target)
    return False


def _is_period(operand: Any) -> bool:
    """생년월일 밖의 사람 날짜에서 잰 years·months 날짜 차."""
    if not isinstance(operand, dict) or not isinstance(operand.get("date_diff"), dict):
        return False
    diff = operand["date_diff"]
    start = diff.get("from")
    if diff.get("unit") not in PERIOD_UNITS or not isinstance(start, dict):
        return False
    name = start.get("user") or start.get("member")
    return isinstance(name, str) and name not in AGE_FIELDS


def list_used_clause_ids(
    rules: Iterable[Rule], tables: Iterable[LookupTable], scopes: Iterable
) -> set[str]:
    used: set[str] = set()
    for rule in rules:
        used.update(rule.evidence_clause_ids)
    for scope in scopes:
        used.update(scope.evidence_clause_ids)
    for table in tables:
        used.update(table.source_clause_ids)
        used.update(table.evidence_clause_ids)
    return used


def _check_rule_values(
    key: str, rule: Rule, clauses: list[Clause], table_units: Mapping[str, int]
) -> list[ObjectFailure]:
    dumped = rule.model_dump(mode="json", by_alias=True)
    trees = [dumped["condition"], dumped["base_date"]]  # 본인확인 규칙은 condition이 None
    numbers = list_source_numbers(clauses, table_units)
    dates = list_source_dates(clauses)
    failures = []
    for tree in trees:
        for value in list_const_numbers(tree):
            if value in SKIP_NUMBERS or round(value, 4) in numbers:
                continue
            detail = f"숫자 {value:,} 이(가) 근거 원문에 없음(단위 환산 포함)"
            failures.append(ObjectFailure(key, FailureReason.NO_EVIDENCE, detail))
        for text in list_const_strings(tree):
            if is_iso_date(text):
                if text not in dates:
                    detail = f"날짜 {text} 이(가) 근거 원문에 없음"
                    failures.append(ObjectFailure(key, FailureReason.NO_EVIDENCE, detail))
            elif is_date_like(text):
                detail = f"날짜 {text} 은(는) YYYY-MM-DD로 쓴다"
                failures.append(ObjectFailure(key, FailureReason.SCHEMA_INVALID, detail))
    return failures


def _check_table_cells(key: str, table: LookupTable, index: ClauseIndex) -> list[ObjectFailure]:
    clauses = index.list_clauses(
        [*table.source_clause_ids, *table.evidence_clause_ids], with_children=True
    )
    numbers = list_source_numbers(clauses, index.table_units)
    if table.origin == LookupTableOrigin.EXTERNAL:
        # 공고에 금액이 없어 도시근로자 월평균소득으로 채운 표(648):
        # 그 연도의 참조 금액이면 근거로 본다
        year = find_data_year(" ".join(c.text for c in clauses))
        numbers = numbers | list_reference_amounts(year) if year is not None else numbers
    missing = [
        value
        for value in table.cells.values()
        if isinstance(value, int | float)
        and not isinstance(value, bool)
        and value not in SKIP_NUMBERS
        and round(value, 4) not in numbers
    ]
    if not missing:
        return []
    examples = ", ".join(f"{v:,}" for v in missing[:3])
    detail = f"원문에 없는 칸 값 {len(missing)}개(예: {examples})"
    return [ObjectFailure(key, FailureReason.NO_EVIDENCE, detail)]
