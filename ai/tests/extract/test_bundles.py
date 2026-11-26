"""묶기(P3 ①②·P4): 제주 청년매입 공고문 + Q&A 응답 원본과 작은 가짜 조항으로 본다."""

import pytest

from oinkoink_ai.extract import build_bundles, relabel_clause_kinds
from oinkoink_ai.extract.bundles import SELECTION_BUNDLE_ID
from oinkoink_ai.schema.codes import ClauseKind, DocumentKind

RANK_TITLE = "■ 입주순위"
CRITERIA_TITLE = "■ 소득 · 자산 기준"
POINTS_TITLE = "■ 동일 순위 내 경합 시 우선순위 결정방법"
QNA_PARENT_SCOPE = {"C-52279bd5-0003", "C-52279bd5-0004", "C-52279bd5-0005"}


def test_qualification_section_bundles(jeju_bundles, find_bundle) -> None:
    rank = find_bundle(jeju_bundles, RANK_TITLE)
    points = find_bundle(jeju_bundles, POINTS_TITLE)

    # 300자 미만인 "2 입주자격…" 제목과 "■ 입주자격"은 뒤 형제 "■ 입주순위"에 합쳐진다
    assert rank.clause_ids[:3] == ["C-b40127b8-0023", "C-b40127b8-0024", "C-b40127b8-0025"]
    assert "C-b40127b8-0029" in rank.clause_ids
    assert rank.clause_kind == ClauseKind.CONDITION and rank.is_extract_target
    assert points.clause_kind == ClauseKind.CONDITION and points.is_extract_target
    # 표 행·재분할 항목도 근거로 쓸 수 있다
    assert {"C-b40127b8-0029-r004", "C-b40127b8-0026-i01"} <= rank.evidence_ids
    assert "[C-b40127b8-0029-r004] 순위: 2순위" in rank.text


def test_common_criteria_section_is_reference_only(jeju_bundles, find_bundle) -> None:
    criteria = find_bundle(jeju_bundles, CRITERIA_TITLE)
    rank = find_bundle(jeju_bundles, RANK_TITLE)

    assert not criteria.is_extract_target
    assert criteria.skip_reason.startswith("공통 기준 절")
    attached = {a.clause_id for a in rank.attachments}
    assert {"C-b40127b8-0031", "C-b40127b8-0032"} <= attached
    assert "C-b40127b8-0031-r002" in rank.evidence_ids  # 붙인 표의 행도 근거로 쓸 수 있다


def test_qna_reference_attaches_parent_scope(jeju_bundles, find_bundle) -> None:
    # 소득·자산 기준 각주(0032)의 "Q&A Ⅰ-1"을 한 단계 따라가 Q&A 1번 질문을 붙인다(161)
    rank = find_bundle(jeju_bundles, RANK_TITLE)
    qna = {a.clause_id: a.reason for a in rank.attachments if a.clause_id.startswith("C-52279bd5")}

    assert set(qna) == QNA_PARENT_SCOPE
    assert all("Q&A Ⅰ-1" in reason for reason in qna.values())
    assert not rank.unresolved_refs


def test_qna_reference_is_unresolved_without_qna_document(jeju_notice, find_bundle) -> None:
    rank = find_bundle(build_bundles(jeju_notice), RANK_TITLE)

    assert [(r.kind, r.target, r.from_clause_id) for r in rank.unresolved_refs] == [
        ("Q&A", "Ⅰ-1", "C-b40127b8-0032")
    ]
    assert rank.unresolved_refs[0].reason == "Q&A 문서 없음"


def test_data_bundles_extract_only_schedule_rent_supply(jeju_bundles) -> None:
    schedule = next(b for b in jeju_bundles if b.section_path[-1:] == ["■ 모집일정"])
    rent = next(b for b in jeju_bundles if b.section_path[-1:] == ["■ 임대기간 및 임대조건"])
    docs = next(b for b in jeju_bundles if b.section_path[-1:] == ["■ 공통 제출서류"])
    # 「■ 온라인 … 서류제출 방법」(300자 미만)은 뒤 형제 「✔ 서류제출 유의사항」에 합쳐진다(511)
    online = next(b for b in jeju_bundles if "C-b40127b8-0065" in b.clause_ids)

    assert schedule.clause_kind == ClauseKind.DATA and schedule.is_extract_target
    assert rent.clause_kind == ClauseKind.DATA and rent.is_extract_target
    assert docs.clause_kind == ClauseKind.DATA and docs.skip_reason == "서류 묶음(S15P31A303-286)"
    assert online.clause_kind == ClauseKind.GUIDE and not online.is_extract_target
    assert not schedule.attachments  # 데이터·안내 묶음에는 명시 참조만 붙인다


def test_selection_bundle_collects_selection_clauses(jeju_bundles) -> None:
    selection = jeju_bundles[-1]
    texts = selection.text

    assert selection.bundle_id == SELECTION_BUNDLE_ID and selection.is_extract_target
    assert "C-b40127b8-0008" in selection.clause_ids  # 예비입주자 자격 60일
    assert "동일 순위" in texts or "경합" in texts
    assert "### 2 입주자격 및 입주자 선정기준 > ■ 입주순위" in texts  # 조항마다 원래 절 제목
    assert set(selection.clause_ids) <= selection.evidence_ids


def test_long_data_bundle_splits_at_clause_boundaries(make_clause, make_document) -> None:
    path = ["■ 임대조건"]
    rows = [make_clause(f"C-aaaaaaaa-{n:04d}", "가" * 3000, path) for n in range(1, 5)]
    bundles = build_bundles(make_document(rows))

    assert [b.bundle_id for b in bundles] == ["B01-1", "B01-2"]
    assert [len(b.clause_ids) for b in bundles] == [2, 2]  # 8,000자를 넘기 전에 나눈다
    assert all(b.is_extract_target and b.clause_kind == ClauseKind.DATA for b in bundles)


def test_relabel_overwrites_clause_kind(jeju_notice, jeju_bundles, find_bundle) -> None:
    rank = find_bundle(jeju_bundles, RANK_TITLE)
    relabeled = {c.clause_id: c for c in relabel_clause_kinds(jeju_notice.clauses, jeju_bundles)}

    assert relabeled["C-b40127b8-0029-r001"].clause_kind == rank.clause_kind
    assert relabeled["C-b40127b8-0001"].clause_kind == ClauseKind.CONDITION  # 금지 문형으로 올림


def test_prohibition_pattern_lifts_guide_bundle(make_clause, make_document) -> None:
    path = ["■ 유의사항"]
    text = "• 외국인은 신청할 수 없습니다. 재외국민은 신청 가능합니다." + "가" * 300
    bundles = build_bundles(make_document([make_clause("C-aaaaaaaa-0001", text, path)]))

    assert (bundles[0].clause_kind, bundles[0].kind_basis) == (ClauseKind.CONDITION, "PROHIBITION")


def test_facility_chapter_prohibition_stays_guide(make_clause, make_document) -> None:
    """864 행복주택: 편의시설 안내 장의 「중복 신청 필요 없음」은 금지 문장이 아니다."""
    text = (
        "* 주거약자용 주택은 기본 장애인 편의증진시설이 설치되어 있습니다."
        " (장애인 편의증진시설 중복 신청 필요 없음)"
        " * 주거약자용 주택 편의시설은 주거약자용 주택 입주자만 신청 가능합니다."
    )
    facility = ["10. 편의시설 설치 안내", "■ 주거약자용 주택 편의시설 설치"]
    other = ["12. 공통 유의사항"]
    kept = build_bundles(
        make_document([make_clause("C-aaaaaaaa-0001", text + "가" * 300, facility)])
    )
    lifted = build_bundles(
        make_document([make_clause("C-aaaaaaaa-0001", text + "가" * 300, other)])
    )

    assert (kept[0].clause_kind, kept[0].kind_basis) == (ClauseKind.GUIDE, "TITLE_WORDS")
    assert (lifted[0].clause_kind, lifted[0].kind_basis) == (ClauseKind.CONDITION, "PROHIBITION")


def test_sale_conversion_criteria_chapter_stays_guide(make_clause, make_document) -> None:
    """869 분양전환형 든든전세주택: 「6 분양전환 시 기준 등」의 소득·자산 기준은 입주자격이 아니다.
    장 제목에 든 공고 제목(「분양전환형 든든전세」, 「(비분양전환)」)은 그대로 분류한다."""
    text = (
        "가구당 월평균 소득의 130% 이하, 자산기준 362,000,000원 이하. 신청할 수 없습니다."
        + "가" * 300
    )
    criteria = ["6 분양전환 시 기준 등", "■ 분양전환 소득 및 자산 요건"]
    kept = build_bundles(make_document([make_clause("C-aaaaaaaa-0001", text, criteria)]))
    assert (kept[0].clause_kind, kept[0].kind_basis) == (ClauseKind.GUIDE, "SALE_CONVERSION")

    chapters = ("분양전환형 든든전세(150호)", "경기남부 든든전세주택(비분양전환) 입주자 모집공고")
    for chapter in chapters:
        path = [chapter, "■ 입주자격"]
        bundles = build_bundles(make_document([make_clause("C-aaaaaaaa-0001", text, path)]))
        assert bundles[0].kind_basis != "SALE_CONVERSION", chapter


def test_rank_definition_lifts_data_bundle(make_clause, make_document) -> None:
    """656: 일정 장 안의 순위 기준 표(GH 국민임대 p.4)는 조건 묶음이고, 일정만 있으면 데이터다."""
    rank = (
        "| 39형/49형 | - (1순위) 공고일 현재 안성시 거주자"
        " - (2순위) 공고일 현재 평택시, 용인시 거주자"
        " - (3순위) 1, 2순위 외 지역 거주자 |\n"
        "| 59형 | - (1순위) 주택청약종합저축에 가입하여 24회 이상 납입한 사람"
        " - (2순위) 주택청약종합저축에 가입하여 6회 이상 납입한 사람 |"
    )
    schedule = (
        "| 1순위 | [1순위] '26.11.24.(화) | [2순위] '26.11.25.(수) | [3순위] '26.11.26.(목) |"
    )
    path = ["2 공 급 일 정", "▮ 공급일정"]
    lifted = build_bundles(make_document([make_clause("C-aaaaaaaa-0001", rank + "가" * 300, path)]))
    kept = build_bundles(
        make_document([make_clause("C-aaaaaaaa-0001", schedule + "가" * 300, path)])
    )

    assert (lifted[0].clause_kind, lifted[0].kind_basis) == (ClauseKind.CONDITION, "RANK")
    assert (kept[0].clause_kind, kept[0].kind_basis) == (ClauseKind.DATA, "TITLE_WORDS")


def test_image_only_clause_is_left_out(make_clause, make_document) -> None:
    """656: 화면 이미지 자리표시뿐인 조항은 묶음 글·근거에 넣지 않는다.

    GH 국민임대 신청 방법 화면 7개가 규칙이 됐다.
    """
    path = ["■ 자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "외국인은 신청할 수 없습니다. " + "가" * 300, path),
        make_clause("C-aaaaaaaa-0002", "![image](/image/placeholder)\n", path),
    ]
    bundle = build_bundles(make_document(clauses))[0]

    assert bundle.clause_ids == ["C-aaaaaaaa-0001"]
    assert "C-aaaaaaaa-0002" not in bundle.evidence_ids
    assert "placeholder" not in bundle.text


def test_short_unit_merges_into_next_sibling_and_long_unit_splits(
    make_clause, make_document
) -> None:
    clauses = [
        make_clause("C-aaaaaaaa-0001", "2 신청자격", ["2 신청자격"], page_index=3),
        make_clause("C-aaaaaaaa-0002", "■ 무주택", ["2 신청자격", "■ 무주택"], page_index=3),
        *[
            make_clause(
                f"C-aaaaaaaa-{n:04d}", "무주택 요건 " * 40, ["2 신청자격", "■ 무주택"], page_index=n
            )
            for n in range(3, 10)
        ],
    ]
    bundles = build_bundles(make_document(clauses))

    assert bundles[0].clause_ids[0] == "C-aaaaaaaa-0001"  # 짧은 장 제목은 뒤 묶음에 붙는다
    assert [b.page_indexes for b in bundles] == [[3, 4, 5, 6, 7], [8, 9]]  # 5쪽을 넘으면 쪼갠다


def test_unfound_appendix_and_same_page_footnote(make_clause, make_document) -> None:
    path = ["■ 소득기준 확인"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "월평균소득은 별표 3 기준을 따릅니다. " + "가" * 300, path),
        make_clause("C-aaaaaaaa-0002", "■ 다른 절", ["■ 다른 절"]),
        make_clause("C-aaaaaaaa-0003", "※ 소득은 세전 금액입니다.", ["■ 다른 절"], top=0.9),
    ]
    bundle = build_bundles(make_document(clauses))[0]

    assert [(r.kind, r.target) for r in bundle.unresolved_refs] == [("별표", "3")]
    assert [(a.clause_id, a.reason) for a in bundle.attachments] == [
        ("C-aaaaaaaa-0003", "같은 쪽 각주")
    ]


@pytest.mark.parametrize(
    "text",
    [
        "「공공주택 특별법 시행규칙」 별표3 제1호 가목부터 마목까지",  # 341 공주 배점표
        "「장애인복지법 시행규칙」[별표1] 장애인의 장애 정도",
        "공공주택 특별법 시행규칙 별표 3에 해당하는 사람",
        "[붙임1] 주택 소유여부 확인 방법 및 판정기준",  # 조항 자신의 제목
        "별표 2 주택소유 판정기준",
    ],
)
def test_law_appendix_and_own_title_are_not_refs(make_clause, make_document, text: str) -> None:
    clauses = [make_clause("C-aaaaaaaa-0001", text + " " + "가" * 300, ["■ 자격"])]
    bundle = build_bundles(make_document(clauses))[0]

    assert not bundle.unresolved_refs


def test_law_appendix_is_marked_by_row(make_clause, make_document) -> None:
    """341: 법령 별표를 인용한 행만 표시한다. 같은 표의 다른 행은 표시하지 않는다."""
    path = ["■ 배점기준"]
    law = "「공공주택 특별법 시행규칙」 별표3 제1호에 해당하는 자 : 3점"
    clauses = [
        make_clause(
            "C-aaaaaaaa-0001", f"| 항목 |\n| 한부모가족 : 3점 |\n| {law} |" + "가" * 300, path
        ),
        make_clause(
            "C-aaaaaaaa-0001-r001", "한부모가족 : 3점", path, parent_clause_id="C-aaaaaaaa-0001"
        ),
        make_clause("C-aaaaaaaa-0001-r002", law, path, parent_clause_id="C-aaaaaaaa-0001"),
    ]
    bundle = build_bundles(make_document(clauses))[0]

    assert bundle.law_ref_clause_ids == {"C-aaaaaaaa-0001", "C-aaaaaaaa-0001-r002"}
    assert not bundle.unresolved_refs


@pytest.mark.parametrize(
    "text",
    [
        # ① 괄호 안 출처(403 LH 영구임대 무주택·소득, GH 845 소득)
        "65세 이상 직계존속부양자(공공주택 특별법 시행규칙 별표3 사목)인 경우 배우자도 무주택",
        "1. 신분별 입주소득 기준(공공주택 특별법 시행규칙 [별표3] ) - 월평균 소득 70%이하",
        "※ 기준(공공주택 특별법 시행규칙 별표4) - 전용면적 50㎡ 미만 (월평균소득 70% 이하)",
        # ② 목마다 이름(LH 영구임대 1순위)
        "* 공공주택 특별법 시행규칙 별표3 제1호 가목(생계․의료수급자), 다목(위안부피해자)",
        # ③ 같은 조항 각주(LH 평택송화 사회취약계층 배점)
        "「공공주택 특별법 시행규칙」 별표3 제1호 가목부터 마목까지에 해당하는 자※ : 3점\n"
        "※ 가. 생계·의료급여 수급자",
        # ④ 같은 문장이 공고문 절을 가리킴(338 793)
        "「 공공주택 특별법 시행규칙 」 [ 별표 5 의 2] 에 따른 신청자격을 충족한 자"
        " ( 「 6. 입주자격 구분별 신청자격 」 참고)에게 공급합니다 .",
        # ⑤ 같은 문장이 공고 안의 값을 가리킴(656 GH 국민임대 0082, 값은 다음 표)
        "▫ 「공공주택특별법 시행규칙」 [별표4] 제3호 사목에 따라 2023년 3월 28일 이후"
        "(당일 포함) 출생 자녀가 있는 경우, 해당 세대의 월평균소득 요건의 충족 여부는"
        " 전년도 도시근로자 가구원수별 가구당 월평균소득 기준비율에"
        " 다음의 값을 가산한 비율을 기준으로 판단합니다.",
        # ⑦ 인용 뒤 목마다 괄호 이름으로 풀어 씀(800 GH 다산메트로3 배점 ⑨)
        "⑨ 사회취약계층 : 3점 (1) 「공공주택 특별법 시행규칙」 별표3제1호 가목부터 마목, 사목,"
        " 아목, 자목, 카목에 해당하는 자 (가목) 「국민기초생활보장법」 제7조제1항제1호 및 제3호에"
        " 의한 생계급여 또는 의료급여수급자 (나목) 국가유공자·보훈보상대상자",
    ],
)
def test_law_appendix_source_note_is_not_marked(make_clause, make_document, text: str) -> None:
    """412: 기준이 공고에 적혀 있고 별표는 출처 표기뿐이면 법령 의존으로 표시하지 않는다."""
    clauses = [make_clause("C-aaaaaaaa-0001", text + " " + "가" * 300, ["■ 자격"])]
    bundle = build_bundles(make_document(clauses))[0]

    assert not bundle.law_ref_clause_ids
    assert not bundle.unresolved_refs


# 800 ⑧: 소득·자산 기준을 법령 별표로 밝힌 문장. 금액표가 같은 묶음에 있으면 출처 표기다
_BONUS_NOTE = (
    "▫소득기준 가산 : 「공공주택특별법 시행규칙」 [별표4]제3호사목에 따라 2023년 3월 28일 이후"
    " 출생한 자녀가 있는 경우, 해당 세대의 월평균소득기준은 전년도 도시근로자 가구원수별 가구당"
    " 월평균 소득기준 비율에 자녀 수 등에 따른 가산 비율을 적용하여 산정합니다."
)
_HEADING_NOTE = (
    "■ 소득 및 자산 보유기준 * 공공주택특별법시행규칙 별표3 제1호 나목, 차목에 해당하는 자"
)
_BONUS_TABLE = (
    "| 가구원 수 | 월평균 | 소득기준(원) | +10% | +20% |\n| --- | --- | --- | --- | --- |\n"
    "| 1인 | 90% | 3,432,027 | - | - |\n| 2인 | 80% | 4,693,016 | 5,279,643 | - |\n"
    "| 3인 | 70% | 5,717,900 | 6,534,743 | 7,351,586 |"
)
_PLAIN_TABLE = (
    "구분: 소득 | 소득 및 자산보유 기준: 월평균 소득 50% 월평균 소득 70% 1인가구 2,669,354원 이하"
    " 3,432,027원 이하 2인가구 3,519,762원 이하 4,693,016원 이하"
)


def _build_with_table(make_clause, make_document, note: str, table: str | None):
    path = ["■ 소득 및 자산 보유기준"]
    clauses = [make_clause("C-aaaaaaaa-0001", note + "\n" + "가" * 300, path)]
    if table is not None:
        clauses.append(make_clause("C-aaaaaaaa-0002", table, path))
    return build_bundles(make_document(clauses))[0]


@pytest.mark.parametrize(
    ("note", "table"),
    [(_BONUS_NOTE, _BONUS_TABLE), (_HEADING_NOTE, _PLAIN_TABLE), (_HEADING_NOTE, _BONUS_TABLE)],
)
def test_income_law_note_with_amount_table_is_not_marked(
    make_clause, make_document, note: str, table: str
) -> None:
    """800 ⑧ 다산 소득 가산·인제서화 제목 줄: 금액표가 같은 묶음에 있으면 법령은 출처 표기다."""
    bundle = _build_with_table(make_clause, make_document, note, table)

    assert not bundle.law_ref_clause_ids
    assert not bundle.unresolved_refs


@pytest.mark.parametrize(
    ("note", "table"),
    [
        # 금액표가 없으면 법령 내용이 있어야 계산된다
        (_BONUS_NOTE, None),
        (_HEADING_NOTE, None),
        # 가산 문장은 표에 가산 칸이 있어야 한다
        (_BONUS_NOTE, _PLAIN_TABLE),
        # 소득·자산 기준이 아닌 위임(712)은 금액표가 있어도 그대로다
        (
            "■ 공급 신청자격 * 공공주택특별법시행규칙 제23조 및 별표6의4 제1호에 해당하는 자",
            _PLAIN_TABLE,
        ),
        # 재계약·할증 안내는 소득·자산을 말하고 금액표가 있어도 위임이다(800 서버 비교 LH 932·992)
        (
            "▪ 2회차 이상 갱신계약 시에는 「공공주택 특별법 시행규칙」 별표 4호에 따른 본래"
            " 국민임대주택 입주자격 요건을 기준으로 재계약 여부를 판단하며, 소득 초과시 할증비율을"
            " 적용하거나 재계약이 거절될 수 있습니다.",
            _BONUS_TABLE,
        ),
        (
            "다음의 대상에 해당하는 입주자의 경우에는 「공공주택 특별법 시행규칙」 별표5의2 및"
            " 국토교통부 고시에 따라 할증(소득, 자산기준 초과에 한함)을 적용하지 않습니다.",
            _PLAIN_TABLE,
        ),
    ],
)
def test_income_law_note_without_matching_table_stays_marked(
    make_clause, make_document, note: str, table: str | None
) -> None:
    """800 ⑧: 금액표가 없거나, 가산 칸이 없거나, 소득·자산 기준이 아니면 법령 의존이다(341)."""
    bundle = _build_with_table(make_clause, make_document, note, table)

    assert bundle.law_ref_clause_ids == {"C-aaaaaaaa-0001"}


def test_heading_law_note_with_article_and_appendix(make_clause, make_document) -> None:
    """712 LH 인제서화: 「제23조 및 별표6의4」는 법령 별표이고, 제목 줄 근거 표기는 출처다."""
    text = "■ 공급 신청자격 * 공공주택특별법시행규칙 제23조 및 별표6의4 제1호"
    clauses = [make_clause("C-aaaaaaaa-0001", text + "\n" + "가" * 300, ["4. 신청자격"])]
    bundle = build_bundles(make_document(clauses))[0]

    assert not bundle.unresolved_refs
    assert not bundle.law_ref_clause_ids


@pytest.mark.parametrize(
    "text",
    [
        # 같은 줄에 요건이 이어지면 출처 표기가 아니라 위임이다
        "■ 공급 신청자격 * 공공주택특별법시행규칙 제23조 및 별표6의4 제1호에 해당하는 자",
        # 기호 제목 줄이 아니면 ⑥이 아니다
        "공공주택특별법시행규칙 제23조 및 별표6의4 제1호",
    ],
)
def test_article_and_appendix_delegation_stays_marked(
    make_clause, make_document, text: str
) -> None:
    """712: 「제n조 및 별표」도 위임이면 법령 의존으로 표시하고, 공고문 안에서 찾지 않는다."""
    clauses = [make_clause("C-aaaaaaaa-0001", text + "\n" + "가" * 300, ["4. 신청자격"])]
    bundle = build_bundles(make_document(clauses))[0]

    assert bundle.law_ref_clause_ids == {"C-aaaaaaaa-0001"}
    assert not bundle.unresolved_refs


@pytest.mark.parametrize(
    "text",
    [
        "「공공주택 특별법 시행규칙」 별표3 제1호에 해당하는 자 : 3점",
        "공공주택 특별법 시행규칙 별표 3에 해당하는 사람",
        "｢공공주택특별법 시행규칙｣ 별표5에 따른 장애인",
        "신청자격(「공공주택 특별법 시행규칙」 별표3에 해당하는 자)",  # 괄호 안이어도 위임
        # 출처 표기와 위임이 한 조항에 함께 있으면 위임을 따른다
        "부양자(공공주택 특별법 시행규칙 별표3 사목)인 경우. "
        "「공공주택 특별법 시행규칙」 별표 3에 해당하는 사람",
        # 「다음」이 다음 문장에 있으면 이 문장은 위임이다(656)
        "「공공주택 특별법 시행규칙」 별표4에 따라 산정한 금액 이하인 자. 다음의 서류를 냅니다.",
    ],
)
def test_law_appendix_delegation_stays_marked(make_clause, make_document, text: str) -> None:
    """412: 법령 내용을 위임한 인용은 그대로 표시한다(341)."""
    clauses = [make_clause("C-aaaaaaaa-0001", text + " " + "가" * 300, ["■ 자격"])]
    bundle = build_bundles(make_document(clauses))[0]

    assert bundle.law_ref_clause_ids == {"C-aaaaaaaa-0001"}


@pytest.mark.parametrize(
    ("text", "ref"),
    [
        ("산정방법 별표 1을 봅니다.", ("별표", "1")),  # "방법"의 "법"은 법령이 아니다
        ("별표 3의 기준을 따릅니다.", ("별표", "3")),  # 조항 첫머리여도 가리키는 문장이다
        ("[붙임2] 참조", ("붙임", "2")),
    ],
)
def test_notice_appendix_refs_stay(
    make_clause, make_document, text: str, ref: tuple[str, str]
) -> None:
    clauses = [make_clause("C-aaaaaaaa-0001", text + " " + "가" * 300, ["■ 자격"])]
    bundle = build_bundles(make_document(clauses))[0]

    assert [(r.kind, r.target) for r in bundle.unresolved_refs] == [ref]


def test_appendix_document_resolves_reference(make_clause, make_document) -> None:
    notice = [
        make_clause("C-aaaaaaaa-0001", "주택소유는 별표 2를 봅니다. " + "가" * 300, ["■ 자격"])
    ]
    appendix = [make_clause("C-bbbbbbbb-0001", "[별표 2] 주택소유 판정기준", [])]
    bundle = build_bundles(make_document(notice), [make_document(appendix, DocumentKind.APPENDIX)])[
        0
    ]

    assert [a.clause_id for a in bundle.attachments] == ["C-bbbbbbbb-0001"]
    assert not bundle.unresolved_refs


def _surcharge_notice(make_clause, ref_text: str) -> list:
    """401: SH 행복주택 꼴. 앞쪽 가산 조항과, 그것을 절 이름으로만 가리키는 자격 조항."""
    overview = ["■ 공급개요"]
    criteria = ["4 신청자격", "○ 일반공급"]
    return [
        make_clause("C-aaaaaaaa-0001", "출생자녀 소득 및 자산 요건 가산 적용", overview),
        make_clause(
            "C-aaaaaaaa-0002", "◦ 2023년 3월 28일 이후 출생자녀가 있으면 가산합니다.", overview
        ),
        make_clause("C-aaaaaaaa-0003", "| 출생 자녀수 | 가산비율 |\n| 1명 | 10%p |", overview),
        make_clause(
            "C-aaaaaaaa-0004", "* 2023년 3월 27일 이전 출생자녀만 있으면 가산 없음", overview
        ),
        make_clause("C-aaaaaaaa-0005", "2세 미만의 자녀 요건 제출 서류", overview),
        make_clause("C-aaaaaaaa-0006", "제출 서류를 안내합니다. " + "가" * 300, overview),
        make_clause(
            "C-aaaaaaaa-0010",
            "① 해당 세대의 월평균소득이 100퍼센트 이하일 것\n"
            + ref_text
            + "\n"
            + "무주택 요건 " * 40,
            criteria,
        ),
    ]


def test_section_name_ref_falls_back_to_subject_line(make_clause, make_document) -> None:
    """401: 절 이름으로 못 찾으면 주제 문구 줄과 그 아래 다음 제목 줄 전까지를 붙인다."""
    ref = (
        "※ 출생자녀 소득 및 자산 요건 가산 적용은 공고문(4.신청자격 및 입주자 선정 방법)을"
        " 참고하시기 바랍니다."
    )
    bundles = build_bundles(make_document(_surcharge_notice(make_clause, ref)))
    bundle = next(b for b in bundles if "C-aaaaaaaa-0010" in b.clause_ids)

    attached = [a for a in bundle.attachments if "주제" in a.reason]
    assert [a.clause_id for a in attached] == [f"C-aaaaaaaa-000{n}" for n in range(1, 5)]
    assert "출생자녀 소득 및 자산 요건 가산 적용" in attached[0].reason
    assert not [r for r in bundle.unresolved_refs if r.kind == "절 이름"]


def test_section_name_ref_without_subject_line_stays_unresolved(make_clause, make_document) -> None:
    ref = "※ 장애인 가산 적용은 공고문(4.신청자격 및 입주자 선정 방법)을 참고하시기 바랍니다."
    bundles = build_bundles(make_document(_surcharge_notice(make_clause, ref)))
    bundle = next(b for b in bundles if "C-aaaaaaaa-0010" in b.clause_ids)

    assert not [a for a in bundle.attachments if "주제" in a.reason]
    assert [r.kind for r in bundle.unresolved_refs] == ["절 이름"]


def test_section_name_ref_to_whole_chapter_uses_subject(make_clause, make_document) -> None:
    """550 SH 2차 행복: 절 이름이 장 「O4 신청자격 및 입주자 선정 방법」 전체(3만 자)를 찾으면
    붙이지 않고 참조 주제로 찾는다."""
    ref = (
        "※ 출생자녀 소득 및 자산 요건 가산 적용은 공고문(4.신청자격 및 입주자 선정 방법)을"
        " 참고하시기 바랍니다."
    )
    chapter = ["O4 신청자격 및 입주자 선정 방법"]
    clauses = [
        *_surcharge_notice(make_clause, ref),
        make_clause("C-aaaaaaaa-0020", chapter[0], chapter),
        make_clause("C-aaaaaaaa-0021", "공통 신청자격 본문 " * 1000, chapter),
    ]
    bundle = next(
        b for b in build_bundles(make_document(clauses)) if "C-aaaaaaaa-0010" in b.clause_ids
    )

    attached = {a.clause_id for a in bundle.attachments}
    assert "C-aaaaaaaa-0021" not in attached
    assert {f"C-aaaaaaaa-000{n}" for n in range(1, 5)} <= attached


def test_selection_bundle_takes_waitlist_section_from_guide(make_clause, make_document) -> None:
    """550 SH 2차 행복: 「◯ 예비입주자」 절은 안내 묶음이어도 선정방식에 넣는다(C-0399)."""
    path = ["O9 동호추첨 및 당첨자·예비(입주)자발표", "◯ 예비입주자"]
    other = ["O9 동호추첨 및 당첨자·예비(입주)자발표", "◯ 당첨자 발표"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 입주자 선정기준", ["■ 입주자 선정기준"]),
        make_clause(
            "C-aaaaaaaa-0002",
            "동일 순위 경쟁 시 추첨으로 선정합니다. " + "가" * 300,
            ["■ 입주자 선정기준"],
        ),
        make_clause("C-aaaaaaaa-0003", "◯ 예비입주자", path),
        make_clause(
            "C-aaaaaaaa-0004",
            "- 공가 발생 시 예비자 순번대로 공급하며, 순번의 유효기간은 영구입니다. " + "나" * 300,
            path,
        ),
        make_clause("C-aaaaaaaa-0005", "◯ 당첨자 발표", other),
        make_clause("C-aaaaaaaa-0006", "- 당첨자는 홈페이지에 발표합니다. " + "다" * 300, other),
    ]
    bundles = build_bundles(make_document(clauses))
    selection = next(b for b in bundles if b.bundle_id == SELECTION_BUNDLE_ID)

    assert "C-aaaaaaaa-0004" in selection.clause_ids
    assert "C-aaaaaaaa-0006" not in selection.clause_ids


def test_procedural_sentence_does_not_lift_guide_bundle(make_clause, make_document) -> None:
    """서류 제출·통보 절차 문장은 금지 문형이 있어도 조건으로 올리지 않는다(229 제주 B18·B19)."""
    path = ["• 상세"]
    procedural = [
        "• 금융정보 제공 동의서를 반드시 제출하여야 하며, 제출하지 아니할 경우 신청이 불가합니다.",
        "③ 분양 완료하였거나 사업주체로부터 부적격자로\n통보받은 날부터 3개월 이내에 처분한 경우",
    ]
    for i, text in enumerate(procedural, 1):
        clause = make_clause(f"C-aaaaaaaa-000{i}", text + " 가" * 200, path)
        bundles = build_bundles(make_document([clause]))
        assert bundles[0].kind_basis == "TITLE_WORDS", text


def _transfer_bundles(make_clause, make_document):
    condition = ["■ 입주자 선정기준"]
    guide = ["유의사항"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 입주자 선정기준", condition),
        make_clause(
            "C-aaaaaaaa-0002", "동일 순위 경쟁 시 추첨으로 선정합니다. " + "가" * 300, condition
        ),
        make_clause("C-aaaaaaaa-0003", "유의사항", guide),
        make_clause(
            "C-aaaaaaaa-0004",
            "우선공급에서 탈락한 신청자는 별도의 신청절차 없이 일반공급 신청자로 전환됩니다. "
            + "나" * 300,
            guide,
        ),
        make_clause(
            "C-aaaaaaaa-0005", "면적은 소수점 둘째 자리까지 표시됩니다. " + "다" * 300, guide
        ),
    ]
    return clauses, build_bundles(make_document(clauses))


def test_selection_bundle_takes_transfer_clause_from_guide(make_clause, make_document) -> None:
    _, bundles = _transfer_bundles(make_clause, make_document)
    selection = next(b for b in bundles if b.bundle_id == SELECTION_BUNDLE_ID)

    assert "C-aaaaaaaa-0002" in selection.clause_ids
    assert "C-aaaaaaaa-0004" in selection.clause_ids  # 안내 묶음의 전환 문장
    assert "C-aaaaaaaa-0005" not in selection.clause_ids  # 같은 안내 묶음의 다른 조항


def test_selection_bundle_does_not_relabel_guide_clause(make_clause, make_document) -> None:
    clauses, bundles = _transfer_bundles(make_clause, make_document)

    kinds = {c.clause_id: c.clause_kind for c in relabel_clause_kinds(clauses, bundles)}

    assert kinds["C-aaaaaaaa-0002"] == ClauseKind.CONDITION
    assert kinds["C-aaaaaaaa-0004"] == ClauseKind.GUIDE


def test_criteria_table_from_other_section_without_criteria_title(
    make_clause, make_document
) -> None:
    """643 SH 도전숙: 기준표가 신청자격 절 안에만 있으면 선정기준 묶음에 그 표만 붙인다.
    임대보증금 표는 머리에 「월평균소득」이 있어도 붙이지 않는다."""
    qual = ["2. 신청자격"]
    rank = ["4. 소득 및 자산 조회, 심사", "○ 입주대상자 선정"]
    table = (
        "| 구분 | 소득 기준 (단위: 원) | 소득 기준 (단위: 원) |\n| --- | --- | --- |\n"
        "| 소득 | 1인 가구 | 2인 가구 |\n| 50% | 2,669,354 | 3,519,762 |"
    )
    rent = (
        "| 호수 | 월평균소득 50%이하 | 월평균소득 50%이하 |\n| --- | --- | --- |\n"
        "| 호수 | 임대보증금 | 월임대료 |\n| 604 | 28,660,000 | 295,400 |"
    )
    clauses = [
        make_clause("C-aaaaaaaa-0001", "1. 모집개요", ["1. 모집개요"]),
        make_clause("C-aaaaaaaa-0002", rent, ["1. 모집개요"]),
        make_clause("C-aaaaaaaa-0003", "2. 신청자격", qual),
        make_clause("C-aaaaaaaa-0004", "라. 소득 및 자산기준에 해당하는 자격 " + "가" * 300, qual),
        make_clause("C-aaaaaaaa-0005", table, qual),
        make_clause("C-aaaaaaaa-0006", "○ 입주대상자 선정", rank),
        make_clause(
            "C-aaaaaaaa-0007", "1순위: 구로구 거주, 월평균소득 50% 이하 자격 " + "나" * 300, rank
        ),
    ]
    bundles = build_bundles(make_document(clauses))
    selection = next(b for b in bundles if "C-aaaaaaaa-0007" in b.clause_ids)
    qualification = next(b for b in bundles if "C-aaaaaaaa-0005" in b.clause_ids)

    assert [(a.clause_id, a.reason) for a in selection.attachments] == [
        ("C-aaaaaaaa-0005", "다른 절의 소득·자산 기준표")
    ]
    assert qualification.attachments == []  # 자기 절의 표는 다시 붙이지 않는다


@pytest.mark.parametrize(
    ("text", "unresolved"),
    [
        ("단독으로 입주해야함(신청서 서명, 붙임1 참조)", []),  # 643 SH 도전숙
        ("금융정보 등 제공동의서 [붙임3] 제출", []),
        ("주택 소유 판정은 붙임1 기준을 따릅니다", [("붙임", "1")]),
    ],
)
def test_unfound_form_appendix_is_not_unresolved(
    make_clause, make_document, text: str, unresolved: list
) -> None:
    path = ["■ 신청자격"]
    clauses = [make_clause("C-aaaaaaaa-0001", text + " 무주택 세대구성원 " + "가" * 300, path)]
    bundle = build_bundles(make_document(clauses))[0]

    assert [(r.kind, r.target) for r in bundle.unresolved_refs] == unresolved


def test_income_holding_criteria_section_is_reference_only(make_clause, make_document) -> None:
    """359 전북: "소득보유기준" 절도 공통 기준이다. 표가 규칙 묶음에 붙고 따로 뽑지 않는다."""
    rule_path = ["■ 세부 자격요건"]
    table_path = ["■ 소득보유기준 (2026년 기준)"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 세부 자격요건", rule_path),
        make_clause(
            "C-aaaaaaaa-0002", "해당 세대의 월평균소득이 70% 이하인 자. " + "가" * 300, rule_path
        ),
        make_clause("C-aaaaaaaa-0003", "■ 소득보유기준 (2026년 기준)", table_path),
        make_clause(
            "C-aaaaaaaa-0004",
            "| 구분 | 1인 |\n| --- | --- |\n| 70% | 3,432,027원 |" + " " * 300,
            table_path,
        ),
    ]
    bundles = build_bundles(make_document(clauses))
    rule = next(b for b in bundles if "C-aaaaaaaa-0002" in b.clause_ids)
    criteria = next(b for b in bundles if "C-aaaaaaaa-0004" in b.clause_ids)

    assert "C-aaaaaaaa-0004" in {a.clause_id for a in rule.attachments}
    assert not criteria.is_extract_target
    assert criteria.skip_reason.startswith("공통 기준 절")


def test_criteria_attaches_nearest_same_title_run(make_clause, make_document) -> None:
    """510 992: 우선·일반에 같은 기준 제목이 있으면 묶음과 가까운 구간 하나만 붙인다."""
    title = "■ 신청가능 소득ㆍ자산기준"
    chapter = "5 신청자격"
    first, second = [chapter, "우선공급", title], [chapter, "일반공급", title]
    clauses = [
        make_clause(
            "C-aaaaaaaa-0001", "월평균소득 기준을 충족할 것. " + "가" * 300, [chapter, "우선공급"]
        ),
        make_clause("C-aaaaaaaa-0002", "| 우선 | 100% |" + " " * 300, first),
        make_clause(
            "C-aaaaaaaa-0003", "월평균소득 기준을 충족할 것. " + "나" * 300, [chapter, "일반공급"]
        ),
        make_clause("C-aaaaaaaa-0004", "| 일반 | 150% |" + " " * 300, second),
    ]
    bundles = build_bundles(make_document(clauses))
    priority = next(b for b in bundles if "C-aaaaaaaa-0001" in b.clause_ids)
    general = next(b for b in bundles if "C-aaaaaaaa-0003" in b.clause_ids)

    assert {a.clause_id for a in priority.attachments} == {"C-aaaaaaaa-0002"}
    assert {a.clause_id for a in general.attachments} == {"C-aaaaaaaa-0004"}


def test_criteria_skips_renewal_titles_and_prohibition_bundles(make_clause, make_document) -> None:
    """510: 갱신 할증 「자산기준 초과」는 기준 절이 아니다. 금지 문형 묶음에는 붙이지 않는다."""
    clauses = [
        make_clause("C-aaaaaaaa-0001", "총자산 기준을 충족할 것. " + "가" * 300, ["3 신청자격"]),
        make_clause("C-aaaaaaaa-0002", "| 자산 | 3.45억 |" + " " * 300, ["■ 자산기준"]),
        make_clause(
            "C-aaaaaaaa-0003", "갱신 시 20% 할증" + " " * 300, ["15 갱신", "■ 자산기준 초과"]
        ),
        make_clause(
            "C-aaaaaaaa-0004",
            "총자산 기준을 넘으면 신청할 수 없습니다. " + "다" * 300,
            ["12 유의사항"],
        ),
    ]
    bundles = build_bundles(make_document(clauses))
    rule = next(b for b in bundles if "C-aaaaaaaa-0001" in b.clause_ids)
    guide = next(b for b in bundles if "C-aaaaaaaa-0004" in b.clause_ids)

    assert {a.clause_id for a in rule.attachments} == {"C-aaaaaaaa-0002"}
    assert guide.kind_basis == "PROHIBITION" and not guide.attachments


def test_definition_term_drops_particle_and_long_source(make_clause, make_document) -> None:
    """510: 「주택이란」의 용어는 「주택」이다. 긴 표 안의 정의는 붙이지 않는다."""
    path = ["3 신청자격"]
    clauses = [
        make_clause(
            "C-aaaaaaaa-0001", "무주택세대구성원일 것. 주택을 소유하지 않을 것. " + "가" * 300, path
        ),
        make_clause(
            "C-aaaaaaaa-0002",
            "무주택세대구성원이란 세대구성원 전원이 주택을 소유하지 않은 세대",
            ["※ 용어"],
        ),
        make_clause(
            "C-aaaaaaaa-0003",
            "주택이란 건축물대장상 주택 " + "| 항목 | 금액 |" * 120,
            ["■ 재산 항목"],
        ),
    ]
    bundles = build_bundles(make_document(clauses))
    rule = next(b for b in bundles if "C-aaaaaaaa-0001" in b.clause_ids)
    reasons = {a.clause_id: a.reason for a in rule.attachments}

    assert reasons.get("C-aaaaaaaa-0002") == "정의「무주택세대구성원」"
    assert "C-aaaaaaaa-0003" not in reasons


def test_definition_in_row_of_long_table_is_attached(make_clause, make_document) -> None:
    """622: 긴 표의 행에 있는 「…를 의미하며」 정의는 그 행을 붙인다(영구임대 B12 출생자녀)."""
    row = (
        "구분: 소득 | 기준: 출생자녀별 가산비율 1명 10%p ※ 출생자녀는 기준일('23.3.28.) 이후"
        " 출생한 자녀(입양 및 태아 포함)를 의미하며, 기준일 이전 출생자녀도 포함"
    )
    clauses = [
        make_clause(
            "C-aaaaaaaa-0001", f"| 구분 | 기준 |\n| {row} |" + "| 자산 | … |" * 80, ["■ 소득"]
        ),
        make_clause("C-aaaaaaaa-0001-r001", row, ["■ 소득"], parent_clause_id="C-aaaaaaaa-0001"),
        make_clause(
            "C-aaaaaaaa-0002",
            "2순위: 출생자녀수(태아포함)별 월평균소득 50% 이하인 자. " + "가" * 300,
            ["4. 입주자 선정 방법"],
        ),
    ]
    bundles = build_bundles(make_document(clauses))
    rank = next(b for b in bundles if "C-aaaaaaaa-0002" in b.clause_ids)
    reasons = {a.clause_id: a.reason for a in rank.attachments}

    assert reasons.get("C-aaaaaaaa-0001-r001") == "정의「출생자녀」"


def test_short_item_does_not_merge_into_next_item(make_clause, make_document) -> None:
    """510 793: 공급구분 아래 짧은 「③ 고령자」를 다음 항목 「④ 일반」에 합치지 않는다.
    유의사항 장의 짧은 「가.」 항목은 지금처럼 다음 형제에 합친다."""
    track = ["6 입주자격", "우선공급"]
    guide = ["11 유의사항", "4. 청각장애인"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "65세 이상일 것", [*track, "③ 고령자"]),
        make_clause("C-aaaaaaaa-0002", "무주택세대구성원일 것. " + "가" * 300, [*track, "④ 일반"]),
        make_clause("C-aaaaaaaa-0003", "청력을 잃은 사람", [*guide, "가. 청력"]),
        make_clause("C-aaaaaaaa-0004", "평형기능 장애. " + "나" * 300, [*guide, "나. 평형"]),
    ]
    bundles = build_bundles(make_document(clauses))

    assert [b.clause_ids for b in bundles] == [
        ["C-aaaaaaaa-0001"],
        ["C-aaaaaaaa-0002"],
        ["C-aaaaaaaa-0003", "C-aaaaaaaa-0004"],
    ]


# ---- 512 안내·서식 묶음, 금지 문형 발췌, 참조, 일정·서류 ----

_FILLER = "가" * 400


@pytest.mark.parametrize(
    ("path", "kind"),
    [
        (["4. 신청자격", "■ 소득·자산 산정방법"], ClauseKind.GUIDE),
        (["12. 사회보장정보시스템 제공 소득 ・ 자산 항목 설명 및 자료 출처"], ClauseKind.GUIDE),
        (["5. 공급일정 및 세부절차", "■ 금융자산 조회 안내"], ClauseKind.GUIDE),
        (["13. 문의처", "[ 별지 5] 기타 자산 · 부채 보유사실 확인서"], ClauseKind.GUIDE),
        # 무주택 예외가 든 산정 기준일, 산정방법 장 아래 기준표, 서류 목록은 그대로다
        (["[주택 및 분양권등]", "■ 무주택(분양권 등 포함)기간 산정 기준일"], ClauseKind.CONDITION),
        (["자산보유기준 및 산정방법", "■ 자산보유기준"], ClauseKind.CONDITION),
        (["6. 신청서류", "■ 신청자격 확인서류"], ClauseKind.CONDITION),
    ],
)
def test_guide_titles_are_not_condition(make_clause, make_document, path, kind) -> None:
    bundle = build_bundles(make_document([make_clause("C-aaaaaaaa-0001", _FILLER, path)]))[0]

    assert bundle.clause_kind == kind


def test_spaced_form_title_is_not_lifted_by_prohibition(make_clause, make_document) -> None:
    """띄어 쓴 서식 제목(「확 약 서」)은 금지 문형이 있어도 조건으로 올리지 않는다(512 김제)."""
    text = "중복 신청하는 경우 전부 무효 처리됨을 확인합니다. " + _FILLER
    clauses = [make_clause("C-aaaaaaaa-0001", text, ["17. 기타", "확 약 서"])]

    assert build_bundles(make_document(clauses))[0].clause_kind == ClauseKind.GUIDE


def test_short_rule_does_not_merge_into_guide_title(make_clause, make_document) -> None:
    """962: 짧은 「불법전대자 입주자격 제한」이 「산정방법」 묶음에 합쳐져 조건으로 남았다."""
    clauses = [
        make_clause(
            "C-aaaaaaaa-0001",
            "불법전대로 적발된 후 4년이 지나지 않은 사람은 입주자격이 없습니다.",
            ["4. 신청자격", "■ 불법전대자 입주자격 제한"],
        ),
        make_clause("C-aaaaaaaa-0002", _FILLER, ["4. 신청자격", "■ 소득․자산 산정방법"]),
    ]
    bundles = build_bundles(make_document(clauses))

    assert [(b.clause_ids, b.clause_kind) for b in bundles] == [
        (["C-aaaaaaaa-0001"], ClauseKind.CONDITION),
        (["C-aaaaaaaa-0002"], ClauseKind.GUIDE),
    ]


def test_prohibition_bundle_sends_only_hit_sentences(make_clause, make_document) -> None:
    text = (
        "주택소유 판정은 규칙에 따릅니다. 인터넷 신청방법을 확인하시기 바랍니다. "
        "중복 신청하는 경우 전부 무효처리 합니다. 배우자 세대분리는 입주가 불가합니다. "
        "주차는 세대당 1대입니다.\n• 관리비는 별도로 냅니다. " + "기타 안내입니다. " * 30
    )
    bundle = build_bundles(
        make_document([make_clause("C-aaaaaaaa-0001", text, ["11. 공통 유의사항"])])
    )[0]

    assert bundle.kind_basis == "PROHIBITION"
    assert "[C-aaaaaaaa-0001 · 1쪽] 인터넷 신청방법을" in bundle.text
    assert "무효처리 합니다. 배우자 세대분리는" in bundle.text
    assert "주택소유 판정" not in bundle.text and "관리비" not in bundle.text
    assert bundle.chars < 400


def test_form_instruction_line_does_not_lift_or_enter_excerpt(make_clause, make_document) -> None:
    """서식 작성요령의 「입주자격에서 탈락될 수 있습니다」는 조건이 아니다(524 전북 B18)."""
    form = (
        "<작성요령 및 유의사항> 1. 무주택여부는 세대구성원 전원을 대상으로 적용합니다. "
        "2. 조회결과 부적격자로 판명될 경우 입주자격에서 탈락될 수 있습니다."
    )
    only_form = build_bundles(
        make_document([make_clause("C-aaaaaaaa-0001", form + "가" * 300, ["■ 유의사항"])])
    )[0]
    mixed = build_bundles(
        make_document(
            [
                make_clause("C-aaaaaaaa-0001", form, ["■ 유의사항"]),
                make_clause(
                    "C-aaaaaaaa-0002",
                    "외국인은 신청할 수 없습니다. " + "기타 안내입니다. " * 30,
                    ["■ 유의사항"],
                ),
            ]
        )
    )[0]

    assert only_form.kind_basis != "PROHIBITION"
    assert mixed.kind_basis == "PROHIBITION"
    assert "외국인은 신청할 수 없습니다" in mixed.text and "작성요령" not in mixed.text


def test_untitled_notice_head_is_not_excerpted(make_clause, make_document) -> None:
    """김제 공고 머리: "60세 이상 신청 접수 가능"이 여기에만 있다(512 실제 호출에서 빠졌다)."""
    text = "60세 이상 신청 접수 가능합니다. 중복 신청하는 경우 전부 무효처리 합니다. " + _FILLER
    bundle = build_bundles(make_document([make_clause("C-aaaaaaaa-0001", text, [])]))[0]

    assert bundle.kind_basis == "PROHIBITION"
    assert "60세 이상" in bundle.text and _FILLER in bundle.text


@pytest.mark.parametrize(
    "text",
    [
        "｢공공주택특별법 시행규칙｣ 별표5에 따른 장애인",  # 반각 괄호(512 LH 916)
        "「주택공급에 관한 규칙」 별표5의2, 별표6의4에 따른 가점",  # 이어 적은 법령 별표
        "목차 ⋯ 3\n<별표1> 주택소유여부 판정기준 ……… 52",  # 목차 줄
        "| [ 붙임 4] 거주 예정 근로자 명단 |",  # 표 칸의 자기 제목(GH 811)
        "첨부된 Q&A를 참고하시기 바랍니다.",  # 번호 없는 Q&A
    ],
)
def test_512_false_refs_are_not_refs(make_clause, make_document, text: str) -> None:
    clauses = [make_clause("C-aaaaaaaa-0001", text + " " + _FILLER, ["■ 자격"])]

    assert not build_bundles(make_document(clauses))[0].unresolved_refs


def test_appendix_mark_block_resolves_by_page(make_clause, make_document) -> None:
    """제목으로 안 잡힌 「[별표 2]」 표시가 있는 쪽을 붙인다. 붙임 서식은 찾기만 한다."""
    clauses = [
        make_clause(
            "C-aaaaaaaa-0001", "주택소유는 [별표 2] 참고. 각서(붙임 3) 제출. " + _FILLER, ["■ 자격"]
        ),
        make_clause("C-aaaaaaaa-0002", "| 구분 | 판정 |", ["14. 기타"], page_index=5),
        make_clause("C-aaaaaaaa-0003", "[별표 2] 주택소유 판정기준", ["14. 기타"], page_index=5),
        make_clause("C-aaaaaaaa-0004", "붙임 3 각서", ["14. 기타"], page_index=6),
        make_clause("C-aaaaaaaa-0005", "본인은 위 내용을 확인합니다.", ["14. 기타"], page_index=6),
    ]
    bundle = build_bundles(make_document(clauses))[0]

    assert [a.clause_id for a in bundle.attachments] == ["C-aaaaaaaa-0002", "C-aaaaaaaa-0003"]
    assert not bundle.unresolved_refs


def test_page_range_ref_attaches_short_range_only(make_clause, make_document) -> None:
    pages = [
        make_clause(f"C-aaaaaaaa-{n:04d}", f"{n}쪽 본문", ["9. 기준"], page_index=n).model_copy(
            update={"printed_page": str(n)}
        )
        for n in range(20, 30)
    ]
    ask = make_clause("C-aaaaaaaa-0001", "공고문 25~27쪽과 20~29쪽 참고. " + _FILLER, ["■ 자격"])
    bundle = build_bundles(make_document([ask, *pages]))[0]

    attached = [a.clause_id for a in bundle.attachments]
    assert attached == ["C-aaaaaaaa-0025", "C-aaaaaaaa-0026", "C-aaaaaaaa-0027", "C-aaaaaaaa-0029"]


def test_rank_schedules_under_schedule_chapter_make_one_data_bundle(
    make_clause, make_document
) -> None:
    """SH 303557: 순위별 묶음이 조건이라 일정이 안 뽑혔다. 3순위 묶음엔 날짜가 없다."""
    chapter = "01 | 공급 일정"
    clauses = [
        make_clause(
            "C-aaaaaaaa-0001", "05.15 10:00 접수 " + _FILLER, [chapter, "□ 일반공급 2순위"]
        ),
        make_clause("C-aaaaaaaa-0002", "인터넷 청약 " + _FILLER, [chapter, "□ 일반공급 3순위"]),
        make_clause(
            "C-aaaaaaaa-0003", "05.18 10:00 접수 " + _FILLER, [chapter, "□ 일반공급 4순위"]
        ),
    ]
    schedules = [b for b in build_bundles(make_document(clauses)) if b.bundle_id.startswith("SCH-")]

    assert [(b.bundle_id, b.section_path, b.clause_ids) for b in schedules] == [
        ("SCH-B01", [chapter], ["C-aaaaaaaa-0001", "C-aaaaaaaa-0002", "C-aaaaaaaa-0003"])
    ]


def test_basic_documents_table_makes_doc_bundle(make_clause, make_document) -> None:
    """GH 780 「■ 기본서류」 표(512)."""
    text = "신분증, 주민등록표등본, 가족관계증명서, 혼인관계증명서를 제출합니다. " + _FILLER
    clauses = [make_clause("C-aaaaaaaa-0001", text, ["8. 제출서류 안내", "■ 기본서류"])]

    assert "DOC-B01" in {b.bundle_id for b in build_bundles(make_document(clauses))}


def test_recruit_overview_sections_are_data_targets(make_clause, make_document) -> None:
    """596 SH 311962: 일정·공급호수·임대가격이 「1. 모집개요」에 있다. 「법인사업자 신청 불가」
    때문에 조건 묶음이 되어 일정 줄이 발췌에서 빠졌고, 공급·임대가격 묶음은 안내로 건너뛰었다."""
    chapter = "1. 모집개요"
    location = "■ 위 치 : 서울시 구로구 경인로 70(오류동 360)"
    schedule = (
        "■ 공고기간 : 2026. 10. 28. ~ 2026. 11. 12. (16일간)\n"
        "■ 신청기간 : 2026. 10. 28. ~ 2026. 11. 12. (16일간)\n"
        "■ 당첨자발표 : 2027. 1. 26.(화)."
    )
    clauses = [
        make_clause("C-aaaaaaaa-0001", "구로구 도전숙 입주자 추가 모집 공고", []),
        make_clause("C-aaaaaaaa-0002", chapter, [chapter]),
        make_clause("C-aaaaaaaa-0003", schedule, [chapter]),
        make_clause("C-aaaaaaaa-0004", "■ 대 상 : 청년창업인 " + _FILLER, [chapter]),
        make_clause("C-aaaaaaaa-0005", "※ 개인사업자만 가능(법인사업자 신청 불가)", [chapter]),
        make_clause("C-aaaaaaaa-0006", location + "\n■ 공급호수 : 총 12세대", [chapter, location]),
        make_clause(
            "C-aaaaaaaa-0007", "| 호수 | 보증금 | 월임대료 |\n" + _FILLER, [chapter, location]
        ),
    ]
    head, supply = build_bundles(make_document(clauses))[:2]

    for bundle in (head, supply):
        assert (bundle.clause_kind, bundle.kind_basis) == (ClauseKind.DATA, "TITLE_WORDS")
        assert bundle.is_extract_target
    assert head.clause_ids[0] == "C-aaaaaaaa-0001"  # 짧은 공고 머리는 모집개요 묶음에 붙는다
    assert schedule in head.text  # 발췌하지 않는다
    assert supply.clause_ids == ["C-aaaaaaaa-0006", "C-aaaaaaaa-0007"]


def test_spaced_recruit_overview_is_data_target(make_clause, make_document) -> None:
    """596 SH 311965: 「1 . 모 집 개 요」 흐름도 표에 신청·발표 일정이 있다."""
    chapter = "1 . 모 집 개 요"
    flow = "| 입주자 모집 공고 | 신청 · 접수 2026. 11. 2.( 월 ) ~ 11. 12.( 목 ) |\n" + _FILLER
    clauses = [
        make_clause("C-aaaaaaaa-0001", chapter, [chapter]),
        make_clause("C-aaaaaaaa-0002", flow, [chapter]),
        make_clause("C-aaaaaaaa-0003", "위치도 " + _FILLER, [chapter, "● 신혼부부 2 차"]),
    ]
    bundles = [b for b in build_bundles(make_document(clauses)) if b.bundle_id.startswith("B")]

    assert [(b.clause_kind, b.is_extract_target) for b in bundles] == [(ClauseKind.DATA, True)] * 2


def test_spaced_qualification_chapter_is_condition_by_title(make_clause, make_document) -> None:
    """613 SH 311965 B04: 띄운 자격 장이 금지 문형으로만 조건이 되어 걸린 문장만 보냈다."""
    chapter = "2 . 입 주 자 격 및 순 위"
    clauses = [
        make_clause(
            "C-aaaaaaaa-0001",
            "무주택세대구성원으로서 소득 기준을 충족하는 사람 " + _FILLER,
            [chapter],
        ),
        make_clause("C-aaaaaaaa-0002", "※ 외국인은 신청할 수 없습니다.", [chapter]),
    ]
    [bundle] = [b for b in build_bundles(make_document(clauses)) if b.bundle_id == "B01"]

    assert (bundle.clause_kind, bundle.kind_basis) == (ClauseKind.CONDITION, "TITLE_WORDS")
    assert "소득 기준을 충족하는 사람" in bundle.text  # 발췌하지 않는다


def test_spaced_supply_overview_is_data_target(make_clause, make_document) -> None:
    """613 GH 800: 「1 공 급 개 요」 사업지구 개요 표."""
    text = "| 공급유형 | 국민임대 | " + _FILLER
    clauses = [make_clause("C-aaaaaaaa-0001", text, ["1 공 급 개 요"])]
    [bundle] = [b for b in build_bundles(make_document(clauses)) if b.bundle_id == "B01"]

    assert (bundle.clause_kind, bundle.is_extract_target) == (ClauseKind.DATA, True)


def test_receipt_period_table_in_guide_section_is_extracted(make_clause, make_document) -> None:
    """631 거창 933: 「■ 접수기간 및 신청장소」 표에 「신청기간 :」 줄이 없어 안내 묶음이 됐다."""
    table = (
        "| 대상 | 접수기간 | 신청장소(방문 · 우편) |\n| --- | --- | --- |\n"
        "| 다자녀 가구 | 2026.11.02.(월)~2026.11.13.(금) (토·일 제외) | 거창군청 |"
    )
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 접수기간 및 신청장소", ["■ 접수기간 및 신청장소"]),
        make_clause("C-aaaaaaaa-0002", table + " " + _FILLER, ["■ 접수기간 및 신청장소"]),
        make_clause("C-aaaaaaaa-0003", "■ 문의처 " + _FILLER, ["■ 문의처"]),
    ]
    bundles = {b.bundle_id: b for b in build_bundles(make_document(clauses))}

    assert bundles["B01"].clause_kind == ClauseKind.DATA
    assert bundles["B01"].skip_reason is None
    assert bundles["B02"].skip_reason == "안내 묶음"


def test_receipt_period_merged_into_documents_section_gets_schedule_bundle(
    make_clause, make_document
) -> None:
    """631 창원 944: 짧은 「■ 신청장소 및 접수기간」이 「■ 신청서류」와 합쳐져 서류 묶음이 됐다."""
    chapter = "3 임대기간 및 임대조건"
    table = (
        "| 순위 | 접수기간 | 신청장소 |\n| --- | --- | --- |\n"
        "| 1, 2순위 | 2026.11.09.(월) ~ 2026.11.13.(금) | 주민등록지 행정복지센터 |"
    )
    receipt = [chapter, "■ 신청장소 및 접수기간"]
    documents = [chapter, "■ 신청서류"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "임대조건 " + _FILLER, [chapter]),
        make_clause("C-aaaaaaaa-0002", "■ 신청장소 및 접수기간", receipt),
        make_clause("C-aaaaaaaa-0003", table, receipt),
        make_clause("C-aaaaaaaa-0004", "■ 신청서류", documents),
        make_clause("C-aaaaaaaa-0005", "주민등록표등본, 가족관계증명서 " + _FILLER, documents),
    ]
    bundles = {b.bundle_id: b for b in build_bundles(make_document(clauses))}

    assert bundles["B02"].skip_reason == "서류 묶음(S15P31A303-286)"
    schedule = bundles["SCH-B02"]
    assert (schedule.clause_kind, schedule.section_path, schedule.clause_ids) == (
        ClauseKind.DATA,
        receipt,
        ["C-aaaaaaaa-0002", "C-aaaaaaaa-0003"],
    )
    assert schedule.skip_reason is None


def test_winner_and_contract_lines_in_guide_are_extracted(make_clause, make_document) -> None:
    """487 SH 2차 행복: 「◯ 당첨자 발표」 절의 발표일·계약 기간 줄을 못 잡아 계약이 빠졌다."""
    path = ["O9 동호추첨 및 당첨자·예비(입주)자발표", "◯ 당첨자 발표"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "◯ 당첨자 발표", path),
        make_clause("C-aaaaaaaa-0002", "- 발표일 : 2027. 1. 29.(금) 16시 이후 " + _FILLER, path),
        make_clause(
            "C-aaaaaaaa-0003", "◦ 온라인(전자)계약 기간 : 2027. 2. 10.(수) 10:00 ~ 2. 16.(화)", path
        ),
    ]
    bundle = build_bundles(make_document(clauses))[0]

    assert (bundle.clause_kind, bundle.skip_reason) == (ClauseKind.DATA, None)


def test_schedule_line_in_condition_section_gets_schedule_bundle(
    make_clause, make_document
) -> None:
    """487 든든 B07: 선정 절의 「입주대상자 선정안내 : 날짜」 줄만 일정 묶음으로 만든다."""
    path = ["6. 선정기준", "■ 서류제출대상자 선정방법"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 서류제출대상자 선정방법", path),
        make_clause(
            "C-aaaaaaaa-0002",
            "1. 신청자가 모집할 호수를 초과하면 순위에 따라 선정 " + _FILLER,
            path,
        ),
        make_clause(
            "C-aaaaaaaa-0003", "■ 입주대상자 선정안내 : 2026.7.7.(화) 이후 개별 안내", path
        ),
    ]
    bundles = {b.bundle_id: b for b in build_bundles(make_document(clauses))}

    assert bundles["B01"].clause_kind == ClauseKind.CONDITION
    schedule = bundles["SCH-B01"]
    assert (schedule.clause_kind, schedule.clause_ids, schedule.skip_reason) == (
        ClauseKind.DATA,
        ["C-aaaaaaaa-0003"],
        None,
    )


def test_lease_term_line_without_date_stays_skipped(make_clause, make_document) -> None:
    """「계약기간 : 2년」처럼 날짜가 뒤에 오지 않으면 일정 줄이 아니다."""
    path = ["O8 최대 거주기간 및 갱신계약"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "O8 최대 거주기간 및 갱신계약", path),
        make_clause("C-aaaaaaaa-0002", "• 임대차 계약기간 : 2년 단위 갱신 " + _FILLER, path),
    ]
    bundle = build_bundles(make_document(clauses))[0]

    assert (bundle.clause_kind, bundle.skip_reason) == (ClauseKind.GUIDE, "안내 묶음")


def test_bare_schedule_line_with_date_promotes_guide(make_clause, make_document) -> None:
    """익산(812): 절차 안내 절의 「• 일정 : ‘26.10.19.(월) ~ 11.12.(목)」이 신청 기간이다."""
    path = ["4. 신청·계약 절차 및 입주안내"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "4. 신청·계약 절차 및 입주안내", path),
        make_clause("C-aaaaaaaa-0002", "□ 입주신청 " + _FILLER, path),
        make_clause("C-aaaaaaaa-0003", "• 일정 : ‘26.10.19.(월) ~ 11.12.(목)", path),
    ]
    bundle = build_bundles(make_document(clauses))[0]

    assert (bundle.clause_kind, bundle.kind_basis, bundle.skip_reason) == (
        ClauseKind.DATA,
        "SCHEDULE_LINE",
        None,
    )


def test_bare_schedule_line_without_date_stays_skipped(make_clause, make_document) -> None:
    """「일정 : 추후 안내」처럼 날짜가 바로 뒤에 오지 않으면 일정 줄이 아니다(812)."""
    path = ["4. 신청·계약 절차 및 입주안내"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "4. 신청·계약 절차 및 입주안내", path),
        make_clause("C-aaaaaaaa-0002", "• 일정 : 추후 개별 안내 " + _FILLER, path),
    ]
    bundle = build_bundles(make_document(clauses))[0]

    assert (bundle.clause_kind, bundle.skip_reason) == (ClauseKind.GUIDE, "안내 묶음")


def test_receipt_title_without_dates_stays_skipped(make_clause, make_document) -> None:
    """날짜가 2개 미만이면 접수기간 제목이어도 올리지 않는다(지금 일정 묶음 규칙과 같음)."""
    clauses = [
        make_clause("C-aaaaaaaa-0001", "■ 접수기간", ["■ 접수기간"]),
        make_clause("C-aaaaaaaa-0002", "추후 별도 안내 " + _FILLER, ["■ 접수기간"]),
    ]
    bundle = build_bundles(make_document(clauses))[0]

    assert (bundle.clause_kind, bundle.skip_reason) == (ClauseKind.GUIDE, "안내 묶음")


def test_rendering_shortens_long_cell_repeated_from_row_above() -> None:
    """514: 위 행에서 내려온 40자 이상 칸은 묶음 글에서 「(위 행과 같음)」. 조항 원문은 그대로다."""
    from oinkoink_ai.extract import SourceDocument
    from oinkoink_ai.parse.document import build_clauses
    from oinkoink_ai.schema.codes import DocumentKind

    long = "공고일 현재 무주택세대구성원으로서 해당 세대의 월평균소득이 기준 이하인 사람"
    html = (
        "<table><thead><tr><th>자격</th><th>순위</th></tr></thead><tbody>"
        f"<tr><td rowspan='2'>{long}</td><td>1순위</td></tr><tr><td>2순위</td></tr>"
        "</tbody></table>"
    )
    box = [{"x": 0.1, "y": 0.1}, {"x": 0.9, "y": 0.1}, {"x": 0.9, "y": 0.9}, {"x": 0.1, "y": 0.9}]
    elements = [
        {
            "id": 0,
            "page": 1,
            "category": "heading1",
            "content": {"text": "■ 입주자 선정기준"},
            "coordinates": box,
        },
        {
            "id": 1,
            "page": 1,
            "category": "table",
            "content": {"text": "", "html": html},
            "coordinates": box,
        },
    ]
    clauses, extras = build_clauses({"elements": elements}, "DOC-aaaaaaaa", "a" * 64)
    bundles = build_bundles(SourceDocument(DocumentKind.NOTICE, clauses, extras))
    rows = [c for c in clauses if c.parent_clause_id]
    text = next(b.text for b in bundles if rows[0].clause_id in b.evidence_ids)

    assert f"자격: {long} | 순위: 1순위" in text
    assert "자격: (위 행과 같음) | 순위: 2순위" in text
    assert rows[1].text == f"자격: {long} | 순위: 2순위"


def test_collected_bundle_skips_house_list(make_clause, make_document) -> None:
    """514 SH 299476: 주택목록 행의 「전세형상호전환상한선」이 전환 기준 묶음에 들어가 공고문 조항을
    상한에서 밀어내지 않게, 주택목록 문서는 묶음에서 보지 않는다."""
    from oinkoink_ai.schema.codes import DocumentKind

    notice = make_document(
        [
            make_clause(
                "C-aaaaaaaa-0001", "월임대료를 보증금으로 상호전환할 수 있습니다.", ["임대조건"]
            )
        ]
    )
    houses = make_document(
        [make_clause("C-bbbbbbbb-h00001", "전세형상호전환상한선 임대보증금: 1억", [])],
        DocumentKind.HOUSE_LIST,
    )

    conversion = next(b for b in build_bundles(notice, [houses]) if b.bundle_id == "CONVERSION")

    assert conversion.clause_ids == ["C-aaaaaaaa-0001"]


def test_collected_bundle_fills_cap_with_text_before_tables(make_clause, make_document) -> None:
    """514 LH 963: 상한은 글 조항으로 먼저 채운다. 큰 표가 전환 이율 문장을 밀어내지 않는다.
    넣은 조항은 문서 순서다."""
    from oinkoink_ai.extract.bundles import CONVERSION_MAX_CHARS
    from oinkoink_ai.parse.document import ClauseExtra

    head = "보증금 전환 기준 표"
    # 표는 상한 안에 들지만, 넣으면 뒤 이율 문장이 들어갈 자리가 없다
    rows = "보증금 전환 시 금액 " + "가" * (CONVERSION_MAX_CHARS - len(head) - 20)
    clauses = [
        make_clause("C-aaaaaaaa-0001", head, ["임대조건"]),
        make_clause("C-aaaaaaaa-0002", rows, ["임대조건"]),
        make_clause("C-aaaaaaaa-0003", "전환 이율은 6%를 적용합니다.", ["임대조건"]),
    ]
    extras = {"C-aaaaaaaa-0002": ClauseExtra(category="table")}

    bundle = next(
        b
        for b in build_bundles(make_document(clauses, extras=extras))
        if b.bundle_id == "CONVERSION"
    )

    assert bundle.clause_ids == ["C-aaaaaaaa-0001", "C-aaaaaaaa-0003"]


_DOC_ROWS = "| 주민등록표등본 | 가족관계증명서 | 신분증 | 인감증명서 |\n" + _FILLER


def _doc_ids(bundles) -> dict[str, list[str]]:
    return {b.bundle_id: b.clause_ids for b in bundles if b.bundle_id.startswith("DOC-")}


@pytest.mark.parametrize(
    "path",
    [
        ["3 . 신 청방법 및 접 수서 류 안 내", "■ 공 통 제 출 서 류"],  # 652 SH 311965 꼴
        ["6. 제 출 서 류"],
    ],
)
def test_spaced_documents_title_makes_doc_bundle(make_clause, make_document, path) -> None:
    """652: 글자 사이 빈칸 때문에 서류 절 제목이 맞지 않았다."""
    clauses = [make_clause("C-aaaaaaaa-0001", _DOC_ROWS, path)]

    assert "DOC-B01" in _doc_ids(build_bundles(make_document(clauses)))


def test_documents_chapter_with_mymy_guide_is_not_doc_bundle(make_clause, make_document) -> None:
    """제주 「4 서류제출 대상자 접수서류 안내」 장 머리의 MyMy 안내는 서류 표가 아니다.

    서류 이름이 여럿 나와도 안내 절 제목이 서류 목록이 아니면 서류 묶음이 아니다.
    """
    path = ["4 서류제출 대상자 접수서류 안내"]
    text = "MyMy서비스: 주민등록표등본, 가족관계증명서, 본인 행정정보 제공요구서 확인서 " + _FILLER
    clauses = [make_clause("C-aaaaaaaa-0001", text, path)]

    assert _doc_ids(build_bundles(make_document(clauses))) == {}


def test_doc_head_line_inside_guide_makes_doc_bundle(make_clause, make_document) -> None:
    """652 LH 61188: 「예비입주자 제출서류」가 안내 절 안 본문 줄이다. 그 줄부터 서류 묶음."""
    from oinkoink_ai.parse.document import ClauseExtra

    path = ["▌예비입주자 발표 확인방법 및 유의사항"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", path[0], path),
        make_clause(
            "C-aaaaaaaa-0002", "• 예비입주자 명단은 개별 통보하지 않습니다. " + _FILLER, path
        ),
        make_clause("C-aaaaaaaa-0003", "예비입주자 제출서류 (공고일 이후 발급분에 한함)", path),
        make_clause("C-aaaaaaaa-0004", "• 서류제출기한 내 해당서류를 반드시 제출", path),
        make_clause("C-aaaaaaaa-0005", _DOC_ROWS, path),
    ]
    extras = {"C-aaaaaaaa-0005": ClauseExtra(category="table")}

    found = _doc_ids(build_bundles(make_document(clauses, extras=extras)))

    assert found == {"DOC-B01-H": ["C-aaaaaaaa-0003", "C-aaaaaaaa-0004", "C-aaaaaaaa-0005"]}


def test_doc_head_needs_table_right_after(make_clause, make_document) -> None:
    """유의사항 문장(「제출서류 미비 시 …」) 뒤에 표가 없으면 서류 묶음을 만들지 않는다."""
    path = ["8. 유의사항"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "제출서류 미비 시 부적격 처리됩니다.", path),
        make_clause("C-aaaaaaaa-0002", "신분증·등본·인감증명서 확인서를 지참 " + _FILLER, path),
    ]

    assert _doc_ids(build_bundles(make_document(clauses))) == {}


def test_doc_head_paragraph_skips_list_items_before_table(make_clause, make_document) -> None:
    """806 LH 61190: 문단 머리 줄 뒤 「▌공통 안내사항」 문단과 「- …」 목록 8줄 다음에 표가 온다."""
    from oinkoink_ai.parse.document import ClauseExtra

    path = ["Ⅱ 신청자격 및 예비입주자 선정방법", "▌일정 및 장소"]
    notes = [f"C-aaaaaaaa-{n:04d}" for n in range(5, 13)]
    clauses = [
        make_clause("C-aaaaaaaa-0001", path[1], path),
        make_clause("C-aaaaaaaa-0002", "• 서류제출대상자는 등기우편으로 발송 " + _FILLER, path),
        make_clause("C-aaaaaaaa-0003", "예비입주자 제출서류 (이후 발급분에 한함)", path),
        make_clause("C-aaaaaaaa-0004", "▌공통 안내사항 [모든 서류는 주민등록번호 표기]", path),
        *[make_clause(cid, "- 서류제출 기한 내 등기우편 미도달시 제외", path) for cid in notes],
        make_clause("C-aaaaaaaa-0013", _DOC_ROWS, path),
    ]
    extras = {
        "C-aaaaaaaa-0001": ClauseExtra(category="heading1"),
        "C-aaaaaaaa-0003": ClauseExtra(category="paragraph"),
        "C-aaaaaaaa-0004": ClauseExtra(category="paragraph"),
        **{cid: ClauseExtra(category="list") for cid in notes},
        "C-aaaaaaaa-0013": ClauseExtra(category="table"),
    }

    found = _doc_ids(build_bundles(make_document(clauses, extras=extras)))

    assert found == {"DOC-B01-H": ["C-aaaaaaaa-0003", "C-aaaaaaaa-0004", *notes, "C-aaaaaaaa-0013"]}


def test_doc_head_heading_counts_list_items(make_clause, make_document) -> None:
    """806 제주 청년매입 「4 서류제출 대상자 접수서류 안내」: 제목 머리 줄은 목록 항목도 센다.

    뒤 네 번째 조항인 MyMy 안내 그림 표를 서류 표로 보지 않는다.
    """
    from oinkoink_ai.parse.document import ClauseExtra

    path = ["4 서류제출 대상자 접수서류 안내"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", path[0], path),
        make_clause("C-aaaaaaaa-0002", "• 공고일 이후 발급한 서류만 인정", path),
        make_clause("C-aaaaaaaa-0003", "• 주민등록표등본, 가족관계증명서 발급 시 " + _FILLER, path),
        make_clause("C-aaaaaaaa-0004", "• 증빙서류 미제출 시 순위 및 가점 인정이 불가", path),
        make_clause("C-aaaaaaaa-0005", "| MyMy서비스 이용 가이드 | 인감증명서 | 등본 |", path),
    ]
    extras = {
        "C-aaaaaaaa-0001": ClauseExtra(category="heading1"),
        "C-aaaaaaaa-0002": ClauseExtra(category="paragraph"),
        "C-aaaaaaaa-0003": ClauseExtra(category="list"),
        "C-aaaaaaaa-0004": ClauseExtra(category="paragraph"),
        "C-aaaaaaaa-0005": ClauseExtra(category="table"),
    }

    found = _doc_ids(build_bundles(make_document(clauses, extras=extras)))

    assert not any(bundle_id.endswith("-H") for bundle_id in found)


def test_contract_guide_with_documents_makes_doc_bundle(make_clause, make_document) -> None:
    """652 LH 020932 「ㅇ 현장 계약 (별도안내)」: 제목에 서류가 없는 계약 지참 서류 표."""
    path = ["9. 당첨 발표 및 계약안내", "ㅇ 현장 계약 (별도안내)"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", path[1], path),
        make_clause(
            "C-aaaaaaaa-0002", "• 당첨자는 아래의 서류를 준비하여 계약을 체결합니다.", path
        ),
        make_clause("C-aaaaaaaa-0003", _DOC_ROWS, path),
    ]

    assert "DOC-B01" in _doc_ids(build_bundles(make_document(clauses)))


def test_proof_section_under_documents_chapter_is_doc_bundle(make_clause, make_document) -> None:
    """652 영구임대 「6. 신청서류 > ■ 신청자격 증명서」: 순위별 증명서 표가 조건 묶음이 됐다."""
    path = ["6. 신청서류 (모든 제출서류는 공고일 이후 발행분에 한함)", "■ 신청자격 증명서"]
    rows = (
        "| 1순위 가목 생계급여 수급자에 해당하는 자 | 국민기초생활수급자 증명서 |\n"
        "| 1순위 라목 한부모가족 지원대상자에 해당하는 자 | 한부모가족 증명서 |\n" + _FILLER
    )
    clauses = [
        make_clause("C-aaaaaaaa-0001", path[1], path),
        make_clause("C-aaaaaaaa-0002", rows, path),
    ]
    bundles = build_bundles(make_document(clauses))

    assert bundles[0].clause_kind == ClauseKind.CONDITION
    assert "DOC-B01" in _doc_ids(bundles)


@pytest.mark.parametrize(
    "head",
    [
        "* 세대구성원의 범위를 확인하신 후 제출 서류 시 세대구성원 전원에 대해 작성",  # LH 931
        "2025년 2차 미리내집\n심사서류제출 신청서",  # SH 299476 서식 제목
        "■ 심사서류 제출방법",  # SH 310650
        "※ 서류심사 제출 서류 중 금융정보 등 제공 동의서 작성 시 유의사항",  # SH 304864
    ],
)
def test_doc_head_skips_notes_forms_and_methods(make_clause, make_document, head) -> None:
    """652 dry-run에서 서류 목록이 아닌 줄이 머리 줄로 잡혔다."""
    from oinkoink_ai.parse.document import ClauseExtra

    path = ["7 기타 유의사항"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", head, path),
        make_clause("C-aaaaaaaa-0002", _DOC_ROWS, path),
    ]
    extras = {"C-aaaaaaaa-0002": ClauseExtra(category="table")}

    assert _doc_ids(build_bundles(make_document(clauses, extras=extras))) == {}


def test_contract_house_form_is_not_doc_bundle(make_clause, make_document) -> None:
    """GH 788 「9. 임대센터 위치안내 > 2. 계약주택」은 현장계약 확인서 양식 칸이다."""
    path = ["9. 임대센터 위치안내", "2. 계약주택"]
    clauses = [make_clause("C-aaaaaaaa-0001", _DOC_ROWS, path)]

    assert _doc_ids(build_bundles(make_document(clauses))) == {}
