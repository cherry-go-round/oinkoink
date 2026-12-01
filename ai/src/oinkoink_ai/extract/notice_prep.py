"""공고 단위 준비(파이프라인 P2c): 공고일, 신청 경로·모집 구분·모집단위 목록. LLM을 부르지 않는다.

묶음 추출보다 먼저 한다. 공고일은 모든 규칙 기준일의 기본값이고(결정 22), 경로 id는 규칙이
가리키는 대상이라 먼저 있어야 한다(결정 36). 실패 상태는 없다.
- 공고일: "모집공고일"·"공고일" 문형과 일정표의 "모집공고" 행에서 뽑는다. 없으면 첫 쪽에 날짜만
  있는 줄(표지)을 쓴다. 그것도 없으면 게시일을 쓰고 NEEDS_REVIEW다. 서로 다른 날짜가 둘 이상
  나와도 NEEDS_REVIEW다.
- 경로: 제목 계층의 "○○ 계층" × 공급구분(일반·우선). 계층 제목이 없으면 자격·선정 장의 공급 구분
  제목(우선공급·일반공급·주거약자)과 그 아래 ①·가. 제목으로 만든다(408). 그것도 없는 공고(청년
  매입임대 등)는 공고 제목의 대상 낱말로 경로 1개를 만들고, 대상 낱말이 없으면 "일반공급"이다.
- 모집 구분·모집단위: 공고 전체 1개씩. 공급 개요표·주택목록에서 나누는 것은 230이다.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date

from oinkoink_ai.extract.bundles import SourceDocument
from oinkoink_ai.schema.codes import (
    ApplicantType,
    ApplyUnit,
    NoticeDateCertainty,
    RecruitUnitKind,
    SupplyClass,
    SupplyFrame,
)
from oinkoink_ai.schema.models import ApplyTrack, Clause, RecruitGroup, RecruitUnit

CRITERIA_DEFAULT = "DEFAULT"
WHOLE = "전체"

_DATE = r"(\d{4}|[‘'’]?\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})"
# "모집공고일은 2026.10.02", "공고일(2026.10.02)", "공고일 : 2026. 10. 2."
# "공고일 현재"는 날짜가 없어 안 걸린다
_NOTICE_DATE_PHRASE = re.compile(r"공고일\s*(?:은|는|:|：|\(|이)?\s*" + _DATE)
# 일정표 행 "입주자 모집공고: ‘26. 8. 28.(금)"
_SCHEDULE_ROW = re.compile(r"모집\s*공고\s*[:：]?\s*" + _DATE)
_DATE_ONLY = re.compile(r"^\s*" + _DATE + r"\s*\.?\s*(?:\(\S\))?\s*$")
# 정정·수정이 붙은 날짜("2022.01.14.수정")는 공고일이 아니다
_REVISION_MARK = re.compile(r"^\s*\.?\s*\(?\s*(?:수정|정정|변경)")

# 대상 낱말 → 신청자 유형. 긴 낱말을 먼저 본다(예비신혼부부 ⊃ 신혼부부)
_APPLICANT_WORDS: tuple[tuple[str, ApplicantType], ...] = (
    ("예비신혼부부", ApplicantType.NEWLYWED),
    ("신혼부부", ApplicantType.NEWLYWED),
    ("신생아", ApplicantType.NEWLYWED),
    ("신혼", ApplicantType.NEWLYWED),
    ("한부모", ApplicantType.SINGLE_PARENT),
    ("대학생", ApplicantType.STUDENT),
    ("취업준비생", ApplicantType.JOB_SEEKER),
    ("청년", ApplicantType.YOUTH),
    ("고령자", ApplicantType.ELDERLY),
    ("어르신", ApplicantType.ELDERLY),
    ("일반", ApplicantType.GENERAL),
)
# "4-2 대학생 계층", "4-4 (예비)신혼부부 · 한부모가족 계층" → 계층 앞 제목 전체(번호 제외)
_TIER = re.compile(r"(.+?)\s*계층")
# 번호 붙은 계층 제목에 "계층"이 없는 꼴: "4-5 고령자", "4-6 주거급여수급자"(230 SH 행복주택),
# 세 단계 "3-2-1. 청년"(510 GH 경기행복)
_NUMBERED_TIER = re.compile(r"^\s*\d+\s*(?:-\s*\d+\s*){1,2}\.?\s+(.+?)\s*$")
# 앞 대괄호 요약 제목 「[신혼부부·한부모가족 계층]」도 같은 계층 이름이 되게 지운다(798 인천산곡)
_TIER_NUMBER = re.compile(r"^[\s\d\-.)○◯■▷▶•①-⑳《〈<\[［【]+")
_HANGUL = re.compile(r"[가-힣]")
_NOT_TIER_WORDS = ("서류", "가점", "배점")  # "■ 사회취약계층 입증서류", "○ 사회취약계층 가점사항"
# 괄호 안은 계층 이름이 아니다: "■ 등기우편 신청 시 (65세 이상 고령자 등 정보취약계층)"(510 918)
_PAREN = re.compile(r"\([^()]*\)?|（[^（）]*）?")
# 계층 이름 뒤 단지 목록 괄호(쉼표가 든 것). "(예비)"·"( 주거약자 )"는 남긴다(511 788)
_UNIT_LIST = re.compile(r"\s*[(（][^()（）]*,[^()（）]*(?:[)）]|$)")
# 신청 방법 제목은 대상 낱말이 있어도 계층이 아니다
_METHOD_TITLE = re.compile(r"신청\s*시|우편|접수|방문")
# 경로 붕괴 검사(510): 조항 글의 "n-n(-n). 대상" 줄. 괄호 앞까지만 본다(788 "3-1. 대학 생 ( …").
# 번호 마디는 1~2자리다. 전화번호("1600-1004", "031-123-4567")·날짜 줄은 계층이 아니다(551)
_TIER_LINE = re.compile(
    r"^\s*\d{1,2}\s*(?:-\s*\d{1,2}\s*){1,2}\.?\s*([^\n(（]{1,20})", re.MULTILINE
)
_TIER_LINE_MARK = re.compile(r"^[\s\d\-.)○◯■▷▶•①-⑳]+")
_SHORT_TIER_TITLE = 12  # 자격·선정 장의 이 길이 이하 대상 제목("청년", "신혼부부ㆍ한부모가족")
MIN_MISSING_TIERS = 2  # 원문 계층 중 경로에 없는 유형이 이만큼이면 경로가 무너진 것으로 본다
# 뒤의 낱말이 앞을 덮는다. "일반공급(주거약자)"는 주거약자다
_SUPPLY_WORDS: tuple[tuple[str, SupplyClass], ...] = (
    ("우선공급", SupplyClass.PRIORITY),
    ("일반공급", SupplyClass.GENERAL),
    ("주거약자", SupplyClass.VULNERABLE),
)
_DEFAULT_LABEL = "일반공급"
_AXIS_CHAPTER = re.compile(r"자격|선정")
_AXIS_MARK = re.compile(r"^\s*(?:[가나다라마바사아자차카타파하]\s*\.|[①-⑳])\s*")
_NOT_AXIS_WORDS = ("가점", "배점", "서류")
_NOT_AXIS_ITEM = re.compile(r"[:：%]")  # "① 신혼부부 맞벌이 우대비율 : 30%p 가산"은 표 설명이다
_ELIGIBILITY_HEADING = re.compile(r"(입주|신청)\s*자격")
_UNIT_KIND = {
    SupplyFrame.COMPLEX: RecruitUnitKind.COMPLEX,
    SupplyFrame.UNIT: RecruitUnitKind.HOUSE_GROUP,
    SupplyFrame.SEARCH: RecruitUnitKind.REGION,
    SupplyFrame.UNCLASSIFIED: RecruitUnitKind.HOUSE_GROUP,
}


@dataclass(frozen=True)
class NoticeMeta:
    """수집이 넘기는 공고 메타 중 P2c가 쓰는 것."""

    notice_version_id: str
    title: str
    posted_on: date  # 기관 게시일. 공고일을 본문에서 못 뽑을 때만 쓴다
    supply_frame: SupplyFrame


@dataclass
class NoticePrep:
    notice_date: date
    notice_date_certainty: NoticeDateCertainty
    notice_date_clause_ids: list[str]
    apply_tracks: list[ApplyTrack]
    recruit_groups: list[RecruitGroup]
    recruit_units: list[RecruitUnit]
    # 경로 id → 원문 표기 낱말(신청자 유형·공급구분). P6b 경로 맞추기가 쓴다
    track_words: dict[str, tuple[str, ...]] = field(default_factory=dict)


def build_notice_prep(notice: SourceDocument, meta: NoticeMeta) -> NoticePrep:
    """공고문 조항으로 공고일·경로·모집 구분·모집단위를 만든다."""
    clauses = notice.clauses
    notice_date, certainty, date_ids = find_notice_date(clauses, meta.posted_on)
    core = meta.notice_version_id.removeprefix("NV-")
    tracks, words = _build_tracks(clauses, meta, core)
    first_id = clauses[0].clause_id
    group = RecruitGroup(
        recruit_group_id=f"RG-{core}-1",
        notice_version_id=meta.notice_version_id,
        name=WHOLE,
        display_order=1,
        evidence_clause_ids=[first_id],
        natural_key=WHOLE,
    )
    unit_evidence = [c.clause_id for c in clauses if "모집단위" in c.text][:1] or [first_id]
    unit = RecruitUnit(
        recruit_unit_id=f"RU-{core}-1",
        notice_version_id=meta.notice_version_id,
        recruit_group_id=group.recruit_group_id,
        unit_kind=_UNIT_KIND[meta.supply_frame],
        name=WHOLE,
        criteria_group=CRITERIA_DEFAULT,
        evidence_clause_ids=unit_evidence,
        natural_key=WHOLE,
    )
    return NoticePrep(
        notice_date=notice_date,
        notice_date_certainty=certainty,
        notice_date_clause_ids=date_ids,
        apply_tracks=tracks,
        recruit_groups=[group],
        recruit_units=[unit],
        track_words=words,
    )


def find_notice_date(
    clauses: list[Clause], posted_on: date
) -> tuple[date, NoticeDateCertainty, list[str]]:
    """공고일, 확정도, 근거 조항 id. 1 공통 정책 3 '공고일 정하기'."""
    found: dict[date, list[str]] = {}
    for clause in clauses:
        for pattern in (_NOTICE_DATE_PHRASE, _SCHEDULE_ROW):
            for match in pattern.finditer(clause.text):
                if _REVISION_MARK.match(clause.text[match.end() :]):
                    continue
                day = _to_date(*match.groups())
                if day is not None:
                    found.setdefault(day, []).append(clause.clause_id)
    if not found:
        for clause in clauses:
            if clause.page_index == 0 and (match := _DATE_ONLY.match(clause.text)):
                day = _to_date(*match.groups())
                if day is not None:
                    found.setdefault(day, []).append(clause.clause_id)
    if not found:
        return posted_on, NoticeDateCertainty.NEEDS_REVIEW, []
    first_day = next(iter(found))  # 문서 순서상 처음 나온 날짜
    certainty = (
        NoticeDateCertainty.CONFIRMED if len(found) == 1 else NoticeDateCertainty.NEEDS_REVIEW
    )
    return first_day, certainty, list(dict.fromkeys(found[first_day]))


def _to_date(year: str, month: str, day: str) -> date | None:
    year = year.lstrip("‘'’")
    full_year = int(year) + 2000 if len(year) == 2 else int(year)
    try:
        return date(full_year, int(month), int(day))
    except ValueError:
        return None


def _build_tracks(
    clauses: list[Clause], meta: NoticeMeta, core: str
) -> tuple[list[ApplyTrack], dict[str, tuple[str, ...]]]:
    apply_unit = (
        ApplyUnit.RECRUIT_UNIT
        if any("모집단위" in c.text for c in clauses)
        else ApplyUnit.HOUSE_TYPE
    )
    candidates = _list_tier_tracks(clauses) or _list_axis_tracks(clauses)
    if not candidates:
        word, applicant = _find_applicant(meta.title)
        if word is None:
            word, applicant = _DEFAULT_LABEL, ApplicantType.GENERAL
        evidence = _list_eligibility_clauses(clauses) or [clauses[0].clause_id]
        candidates = [(word, applicant, SupplyClass.GENERAL, evidence)]

    tracks: list[ApplyTrack] = []
    words: dict[str, tuple[str, ...]] = {}
    for label, applicant, supply, evidence in candidates:
        base = f"AT-{core}-{applicant.value.lower()}-{supply.value.lower()}"
        track_id = base
        n = 2
        while any(t.apply_track_id == track_id for t in tracks):
            track_id, n = f"{base}-{n}", n + 1
        natural_key = f"{applicant.value}|{supply.value}|{CRITERIA_DEFAULT}"
        if applicant == ApplicantType.OTHER or any(t.natural_key == natural_key for t in tracks):
            # 사전에 없는 계층이나 같은 코드 조합이 둘이면 원문 표기로 구분한다
            natural_key = f"{natural_key}|{re.sub(r'\s+', '', label).upper()}"
        tracks.append(
            ApplyTrack(
                apply_track_id=track_id,
                notice_version_id=meta.notice_version_id,
                applicant_type=applicant,
                supply_class=supply,
                criteria_group=CRITERIA_DEFAULT,
                apply_unit=apply_unit,
                source_label=label,
                evidence_clause_ids=evidence,
                natural_key=natural_key,
            )
        )
        supply_word = next(w for w, code in _SUPPLY_WORDS if code == supply)[:2]
        words[track_id] = (label, supply_word)
    return tracks, words


def _list_tier_tracks(
    clauses: list[Clause],
) -> list[tuple[str, ApplicantType, SupplyClass, list[str]]]:
    """제목 계층의 "○○ 계층" × 공급구분. 계층이 없으면 빈 목록."""
    found: dict[tuple[str, SupplyClass], list[str]] = {}
    for clause in clauses:
        path = clause.section_path
        in_axis = bool(path) and bool(_AXIS_CHAPTER.search(path[0]))
        label = next((t for title in path if (t := _find_tier(title, in_axis))), None)
        if label is None:
            continue
        supply = SupplyClass.GENERAL
        for title in clause.section_path:
            supply = _find_supply(title) or supply
        if SupplyClass.VULNERABLE == _find_supply(label):
            # "청년 ( 주거약자 )" 아래 "■ 일반공급대상자"는 주거약자 경로다(511 788)
            supply = SupplyClass.VULNERABLE
        found.setdefault((label, supply), []).append(clause.clause_id)
    return _to_candidates(found)


def _list_axis_tracks(
    clauses: list[Clause],
) -> list[tuple[str, ApplicantType, SupplyClass, list[str]]]:
    """자격·선정 장의 공급 구분 제목 × 그 아래 ①·가. 제목(408). 아래 항목이 없으면 공급 구분 자체다.

    793 "5. 기본 입주자격 > 우선공급 > ① 철거민 등", 308340 "5. 입주자 선정 > 가. 일반공급(일반)".
    """
    found: dict[tuple[str, SupplyClass], list[str]] = {}
    with_items: set[str] = set()
    for clause in clauses:
        path = clause.section_path
        if not path or not _AXIS_CHAPTER.search(path[0]):
            continue
        at = next((i for i, title in enumerate(path) if _is_axis_title(title)), None)
        if at is None:
            continue
        axis = path[at]
        supply = _find_supply(axis) or SupplyClass.GENERAL
        item = next((t for t in path[at + 1 :] if _is_axis_item(t)), None)
        if item is not None:
            with_items.add(axis)
        label = _AXIS_MARK.sub("", item or axis).strip()
        found.setdefault((label, supply), []).append(clause.clause_id)
    bare = {
        (_AXIS_MARK.sub("", axis).strip(), _find_supply(axis) or SupplyClass.GENERAL)
        for axis in with_items
    }
    return _to_candidates({key: ids for key, ids in found.items() if key not in bare})


def _is_axis_title(title: str) -> bool:
    compact = _AXIS_MARK.sub("", title).replace(" ", "")
    if any(word in compact for word in _NOT_AXIS_WORDS):
        return False
    return compact.startswith(("우선공급", "일반공급", "주거약자"))


def _is_axis_item(title: str) -> bool:
    if _AXIS_MARK.match(title):
        return not _NOT_AXIS_ITEM.search(title)
    # 기호 없는 짧은 대상 제목도 항목이다(511 992 "우선공급 > 청년", "일반공급 > 고령자")
    name = title.strip()
    return len(name.replace(" ", "")) <= _SHORT_TIER_TITLE and (
        _find_applicant(name)[1] != ApplicantType.OTHER
    )


def _find_supply(title: str) -> SupplyClass | None:
    compact = title.replace(" ", "")
    supply = None
    for word, code in _SUPPLY_WORDS:
        if word in compact:
            supply = code
    return supply


def _to_candidates(
    found: dict[tuple[str, SupplyClass], list[str]],
) -> list[tuple[str, ApplicantType, SupplyClass, list[str]]]:
    result = []
    for (label, supply), clause_ids in found.items():
        _, applicant = _find_applicant(label)
        result.append((label, applicant, supply, clause_ids[:2]))
    return result


def _find_tier(title: str, in_axis: bool = False) -> str | None:
    """계층 제목이면 계층 이름(번호 제외), 아니면 None.

    "○○ 계층" 꼴, 또는 번호 붙은 제목("4-5 고령자")에 대상 낱말·"수급자"가 있고 "자격"·"공급"이
    없는 꼴이다("4-1 공통 신청자격", "2-1 일반공급 일정"은 계층이 아니다). 단 대상 낱말이 있고
    "…공급대상자"로 끝나는 번호 제목은 계층이다("4-5. 통합공공임대 일반공급대상자", 794). 자격·선정
    장 안(in_axis)이면 대상 낱말이 없는 짧은 번호 제목도 계층이다("4-6. 산업단지 근로자", 671).
    서류·가점 제목은 대상 이름이 들어 있어도 계층이 아니다("■ 사회취약계층 입증서류"(341),
    "○ 사회취약계층 가점사항"(408)). 괄호 안 낱말과 신청 방법 제목
    ("■ 등기우편 신청 시 (… 고령자 등 정보취약계층)")도 계층이 아니다(510).
    """
    if _is_not_tier_title(title) or not _HANGUL.search(_TIER_NUMBER.sub("", title)):
        return None  # 한글이 없는 제목(출력 시각 「2026-11-18 14:44:24」, 863)은 계층이 아니다
    bare = _PAREN.sub("", title)  # 판정은 괄호를 지우고, 이름은 원문 그대로("(예비)신혼부부")
    if _TIER.search(bare) and (match := _TIER.search(title)):
        label = _UNIT_LIST.sub("", _TIER_NUMBER.sub("", match.group(1))).strip()
        # "■ 공급계층 재청약 가능", 띄어 쓴 "■ 공 급계층"(510 788)
        return label if label and "공급" not in label.replace(" ", "") else None
    match, bare_match = _NUMBERED_TIER.match(title), _NUMBERED_TIER.match(bare)
    if match is None or bare_match is None:
        return None
    name = bare_match.group(1)
    _, applicant = _find_applicant(name)
    compact = name.replace(" ", "")
    supply_target = compact.endswith("공급대상자") and applicant != ApplicantType.OTHER
    if "자격" in name or ("공급" in compact and not supply_target):
        return None
    label = _UNIT_LIST.sub("", match.group(1)).strip()
    if applicant != ApplicantType.OTHER or "수급자" in name:
        return label
    short = len(name.replace(" ", "")) <= _SHORT_TIER_TITLE
    return label if in_axis and short else None


def _is_not_tier_title(title: str) -> bool:
    """대상 이름이 있어도 계층이 아닌 제목·줄: 서류·가점·배점, 신청 방법(괄호 안은 보지 않음)."""
    bare = _PAREN.sub("", title)
    return any(word in bare for word in _NOT_TIER_WORDS) or bool(_METHOD_TITLE.search(bare))


def list_missing_tiers(clauses: list[Clause], tracks: list[ApplyTrack]) -> list[str]:
    """원문에 계층으로 나오는데 경로에 없는 신청자 유형(510). 길이가 `MIN_MISSING_TIERS` 이상이면
    경로가 무너진 것이다.

    원문 계층 표시는 조항 글의 "n-n. 대상" 줄과, 자격·선정 장 아래의 짧은 대상 제목이다. 제목을
    못 잡으면(788 "3-1. 대학 생 ( … )" 40자 초과, 992 형제 제목) 경로가 하나로 합쳐져 계층별
    요건이 한 경로에 AND로 걸린다. 취업준비생은 대학생 갈래라 세지 않는다. 계층 고르기와 같이
    서류·가점·신청 방법 제목("청년 입증서류", "신혼부부 가점")과 전화번호 줄은 세지 않는다(551).
    """
    found: set[ApplicantType] = set()
    for clause in clauses:
        for match in _TIER_LINE.finditer(clause.text):
            if not _is_not_tier_title(match.group(1)):
                found.add(_find_applicant(match.group(1))[1])
        path = clause.section_path
        if path and _AXIS_CHAPTER.search(path[0]):
            for title in path[1:]:
                name = _TIER_LINE_MARK.sub("", title)
                if _is_not_tier_title(name):
                    continue
                if len(name.replace(" ", "")) <= _SHORT_TIER_TITLE or "계층" in name:
                    found.add(_find_applicant(name)[1])
    present = {t.applicant_type for t in tracks}
    ignored = {ApplicantType.OTHER, ApplicantType.GENERAL, ApplicantType.JOB_SEEKER}
    return sorted(a.value for a in found - present - ignored)


def _find_applicant(text: str) -> tuple[str | None, ApplicantType]:
    compact = text.replace(" ", "")
    for word, applicant in _APPLICANT_WORDS:
        if word in compact:
            return word, applicant
    return None, ApplicantType.OTHER


def _list_eligibility_clauses(clauses: list[Clause]) -> list[str]:
    """ "입주자격"·"신청자격" 제목 바로 아래 본문 조항 2개(제목 조항 자체는 뺀다)."""
    for clause in clauses:
        path = clause.section_path
        if not path or not _ELIGIBILITY_HEADING.search(path[-1]) or _is_heading(clause):
            continue
        same = [c.clause_id for c in clauses if c.section_path == path and not _is_heading(c)]
        return same[:2]
    return []


def _is_heading(clause: Clause) -> bool:
    return bool(clause.section_path) and clause.text.strip() == clause.section_path[-1].strip()
