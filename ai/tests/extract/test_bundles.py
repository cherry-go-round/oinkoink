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
