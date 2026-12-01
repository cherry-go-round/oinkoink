"""공고 단위 준비(P2c): 공고일과 신청 경로·모집 구분·모집단위."""

from datetime import date

from oinkoink_ai.extract.notice_prep import (
    NoticeMeta,
    build_notice_prep,
    find_notice_date,
    list_missing_tiers,
)
from oinkoink_ai.schema.codes import (
    ApplicantType,
    ApplyUnit,
    NoticeDateCertainty,
    RecruitUnitKind,
    SupplyClass,
    SupplyFrame,
)

POSTED = date(2026, 9, 30)


def _meta(title: str = "청년 매입임대주택 예비입주자 모집 공고") -> NoticeMeta:
    return NoticeMeta("NV-T1-1", title, POSTED, SupplyFrame.UNIT)


def test_jeju_notice(jeju_notice) -> None:
    prep = build_notice_prep(jeju_notice, _meta())

    assert (prep.notice_date, prep.notice_date_certainty) == (
        date(2026, 10, 2),
        NoticeDateCertainty.CONFIRMED,
    )
    assert prep.notice_date_clause_ids[0] == "C-b40127b8-0001"  # "모집공고일은 2026.10.02(금)"
    [track] = prep.apply_tracks
    assert (track.applicant_type, track.supply_class, track.natural_key) == (
        ApplicantType.YOUTH,
        SupplyClass.GENERAL,
        "YOUTH|GENERAL|DEFAULT",
    )
    assert track.apply_unit == ApplyUnit.RECRUIT_UNIT  # "주택군을 모집단위로"
    # 근거는 입주자격 제목 줄이 아니라 그 아래 본문
    assert track.evidence_clause_ids == ["C-b40127b8-0025", "C-b40127b8-0026"]
    assert [g.name for g in prep.recruit_groups] == ["전체"]
    assert prep.recruit_units[0].unit_kind == RecruitUnitKind.HOUSE_GROUP


def test_notice_date_patterns(make_clause) -> None:
    def find(*texts: str, page_index: int = 1):
        clauses = [
            make_clause(f"C-aaaaaaaa-{i:04d}", text, [], page_index=page_index)
            for i, text in enumerate(texts, 1)
        ]
        return find_notice_date(clauses, POSTED)

    assert find("입주자 모집공고: ‘26. 8. 28.(금)")[:2] == (
        date(2026, 8, 28),
        NoticeDateCertainty.CONFIRMED,
    )
    # 정정·수정이 붙은 날짜는 공고일이 아니다
    assert find("공고일 2022.01.14.수정")[1] == NoticeDateCertainty.NEEDS_REVIEW
    # 서로 다른 공고일이 둘이면 앞의 것 + 확인 필요
    assert find("공고일: 2026.10.02", "모집공고일은 2026.10.05")[:2] == (
        date(2026, 10, 2),
        NoticeDateCertainty.NEEDS_REVIEW,
    )
    # 문형이 없으면 첫 쪽의 날짜만 있는 줄(표지)
    assert find("2025. 12. 31.", page_index=0)[:2] == (
        date(2025, 12, 31),
        NoticeDateCertainty.CONFIRMED,
    )
    # 아무것도 없으면 게시일 + 확인 필요
    assert find("공고일 현재 무주택자")[:2] == (POSTED, NoticeDateCertainty.NEEDS_REVIEW)


def test_tier_headings_make_tracks(make_clause, make_document) -> None:
    clauses = [
        make_clause("C-aaaaaaaa-0001", "모집공고일은 2026.10.02", []),
        make_clause("C-aaaaaaaa-0002", "대학생 일반", ["4-2 대학생 계층", "○ 일반공급"]),
        make_clause("C-aaaaaaaa-0003", "대학생 우선", ["4-2 대학생 계층", "○ 우선공급"]),
        make_clause("C-aaaaaaaa-0004", "청년 일반", ["4-3 청년 계층", "○ 일반공급"]),
        make_clause("C-aaaaaaaa-0005", "주거급여", ["4-4 주거급여수급자 계층"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("행복주택 입주자 모집"))

    assert [t.natural_key for t in prep.apply_tracks] == [
        "STUDENT|GENERAL|DEFAULT",
        "STUDENT|PRIORITY|DEFAULT",
        "YOUTH|GENERAL|DEFAULT",
        "OTHER|GENERAL|DEFAULT|주거급여수급자",  # 사전에 없는 계층은 원문 표기로 구분
    ]
    assert len({t.apply_track_id for t in prep.apply_tracks}) == 4
    assert prep.apply_tracks[1].evidence_clause_ids == ["C-aaaaaaaa-0003"]
    assert prep.apply_tracks[0].apply_unit == ApplyUnit.HOUSE_TYPE  # "모집단위" 낱말 없음


def test_sh_tier_headings_without_tier_word(make_clause, make_document) -> None:
    """230 SH 행복주택: 계층 이름이 여러 낱말이거나 "계층"이 없는 번호 제목도 계층이다."""
    path = ["신청 자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "공통", [*path, "4-1 공통 신청자격", "▶ 소득기준"]),
        make_clause(
            "C-aaaaaaaa-0002", "신혼", [*path, "4-4 (예비)신혼부부 · 한부모가족 계층", "○ 일반공급"]
        ),
        make_clause("C-aaaaaaaa-0003", "고령자", [*path, "4-5 고령자", "○ 우선공급"]),
        make_clause("C-aaaaaaaa-0004", "주거급여", [*path, "4-6 주거급여수급자", "○ 일반공급"]),
        make_clause("C-aaaaaaaa-0005", "서류", ["계층별 제출 서류", "▶ 대학생"]),  # 번호 없음
    ]
    prep = build_notice_prep(make_document(clauses), _meta("행복주택 입주자 모집"))

    assert [(t.natural_key, t.source_label) for t in prep.apply_tracks] == [
        ("NEWLYWED|GENERAL|DEFAULT", "(예비)신혼부부 · 한부모가족"),
        ("ELDERLY|PRIORITY|DEFAULT", "고령자"),
        ("OTHER|GENERAL|DEFAULT|주거급여수급자", "주거급여수급자"),
    ]


def test_numbered_tier_outside_dictionary_in_axis_chapter(make_clause, make_document) -> None:
    """671 화성 동탄 행복주택: 자격·선정 장의 「4-6. 산업단지 근로자」는 사전에 없어도 계층이다."""
    path = ["4. 신청자격 및 입주자 선정방법"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "공통", [*path, "4-1. 공통 신청자격"]),
        make_clause("C-aaaaaaaa-0002", "고령자", [*path, "4-5. 고령자", "■ 공급대상자"]),
        make_clause("C-aaaaaaaa-0003", "산단", [*path, "4-6. 산업단지 근로자", "■ 공급대상자"]),
        make_clause("C-aaaaaaaa-0004", "서류", [*path, "4-7. 서류제출 안내"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("행복주택 입주자 모집"))

    assert [(t.natural_key, t.source_label) for t in prep.apply_tracks] == [
        ("ELDERLY|GENERAL|DEFAULT", "고령자"),
        ("OTHER|GENERAL|DEFAULT|산업단지근로자", "산업단지 근로자"),
    ]


def test_title_without_hangul_is_not_tier(make_clause, make_document) -> None:
    """863: 출력 시각 「2026-11-18 14:44:24」가 절 제목이 돼도 경로 「14:44:24」를 만들지 않는다."""
    path = ["3. 신청자격 및 입주자 선정방법"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "청년", [*path, "3-2. 청년 계층"]),
        make_clause("C-aaaaaaaa-0002", "기준", [*path, "2026-11-18 14:44:24", "■ 순위"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("행복주택 예비입주자 모집"))

    assert [t.source_label for t in prep.apply_tracks] == ["청년"]


def test_bracketed_summary_tier_is_same_track(make_clause, make_document) -> None:
    """798 인천산곡 행복주택: p.1 요약 「[신혼부부·한부모가족 계층]」과 본문
    「3-1. 신혼부부·한부모가족 계층」은 같은 계층이라 경로가 하나다."""
    path = ["3. 신청자격 및 입주자 선정방법", "3-1. 신혼부부·한부모가족 계층"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "요약", ["[신혼부부·한부모가족 계층]"]),
        make_clause("C-aaaaaaaa-0002", "소득", path),
        make_clause("C-aaaaaaaa-0003", "요약2", ["【청년 계층】"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("행복주택 예비입주자 모집"))

    assert [(t.natural_key, t.source_label) for t in prep.apply_tracks] == [
        ("NEWLYWED|GENERAL|DEFAULT", "신혼부부·한부모가족"),
        ("YOUTH|GENERAL|DEFAULT", "청년"),
    ]
    assert prep.apply_tracks[0].evidence_clause_ids == ["C-aaaaaaaa-0001", "C-aaaaaaaa-0002"]


def test_numbered_supply_target_title_is_tier(make_clause, make_document) -> None:
    """794 포항블루밸리 행복주택: 「4-5. 통합공공임대 일반공급대상자」는 「공급」이 있어도 계층이다.
    대상 낱말이 없거나 「…공급대상자」로 끝나지 않는 공급 제목은 지금처럼 계층이 아니다."""
    path = ["4. 신청자격 및 입주자 선정방법"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "청년", [*path, "4-1. 청년 계층"]),
        make_clause("C-aaaaaaaa-0002", "고령자", [*path, "4-3. 고령자"]),
        make_clause(
            "C-aaaaaaaa-0003", "소득", [*path, "4-5. 통합공공임대 일반공급대상자", "① 소득"]
        ),
        make_clause("C-aaaaaaaa-0004", "일정", [*path, "4-6. 일반공급 일정"]),
        make_clause("C-aaaaaaaa-0005", "대상", [*path, "4-7. 공급대상자"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("행복주택 입주자 모집"))

    assert [(t.natural_key, t.source_label) for t in prep.apply_tracks] == [
        ("YOUTH|GENERAL|DEFAULT", "청년"),
        ("ELDERLY|GENERAL|DEFAULT", "고령자"),
        ("GENERAL|GENERAL|DEFAULT", "통합공공임대 일반공급대상자"),
    ]
    assert prep.apply_tracks[2].evidence_clause_ids == ["C-aaaaaaaa-0003"]


def test_numbered_title_outside_dictionary_outside_axis_chapter(make_clause, make_document) -> None:
    """자격·선정 장 밖의 번호 제목은 사전 낱말이 없으면 계층이 아니다(671 전과 같다)."""
    clauses = [
        make_clause("C-aaaaaaaa-0001", "고령자", ["4. 신청자격", "4-5. 고령자"]),
        make_clause("C-aaaaaaaa-0002", "단지", ["2. 모집대상 주택", "2-1. 화성동탄 단지"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("행복주택 입주자 모집"))

    assert [t.natural_key for t in prep.apply_tracks] == ["ELDERLY|GENERAL|DEFAULT"]


def test_document_title_with_tier_word_is_not_tier(make_clause, make_document) -> None:
    """341 공주 국민임대: 서류 제목의 "계층"으로 경로를 만들지 않는다."""
    title = "■ 사회취약계층 입증서류 (해당자만 제출)"
    clauses = [make_clause("C-aaaaaaaa-0001", "수급자 증명서", ["9. 제출서류", title])]
    prep = build_notice_prep(make_document(clauses), _meta("국민임대 입주자 모집"))

    [track] = prep.apply_tracks
    assert track.natural_key == "GENERAL|GENERAL|DEFAULT"


def test_title_without_target_word_is_general(make_clause, make_document) -> None:
    """408: 공고 제목을 경로 이름으로 쓰지 않는다."""
    clauses = [make_clause("C-aaaaaaaa-0001", "모집공고일은 2026.10.02", [])]
    prep = build_notice_prep(make_document(clauses), _meta("2026년 2차 매입임대 모집"))

    [track] = prep.apply_tracks
    assert track.applicant_type == ApplicantType.GENERAL
    assert track.source_label == "일반공급"


def test_points_title_with_tier_word_is_not_tier(make_clause, make_document) -> None:
    """338 308340: "○ 사회취약계층 가점사항"은 경로가 아니다."""
    clauses = [make_clause("C-aaaaaaaa-0001", "3점", ["6. 선정기준", "○ 사회취약계층 가점사항"])]
    prep = build_notice_prep(make_document(clauses), _meta("국민임대 입주자 모집"))

    assert [t.source_label for t in prep.apply_tracks] == ["일반공급"]


def test_same_tier_with_marks_is_one_track(make_clause, make_document) -> None:
    """LH 정선사북 행복주택: 표기가 달라도 같은 계층이고 "공급계층"은 계층이 아니다."""
    chapter = "3. 신청자격 및 입주자 선정방법"
    clauses = [
        make_clause("C-aaaaaaaa-0001", "개요", ["1. 건설위치", "① 대학생 계층"]),
        make_clause("C-aaaaaaaa-0002", "자격", [chapter, "3-1. 대학생 계층"]),
        make_clause("C-aaaaaaaa-0003", "개요", ["1. 건설위치", "③ 신혼부부·한부모가족 계층"]),
        make_clause("C-aaaaaaaa-0004", "자격", [chapter, "3-3. 신혼부부·한부모가족 계층"]),
        make_clause(
            "C-aaaaaaaa-0005", "가산", [chapter, "《 신혼부부·한부모가족 계층 출생자녀 수"]
        ),
        make_clause("C-aaaaaaaa-0006", "재청약", [chapter, "■ 공급계층 재청약 가능"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("정선사북 행복주택 입주자 추가모집"))

    assert [(t.natural_key, t.source_label) for t in prep.apply_tracks] == [
        ("STUDENT|GENERAL|DEFAULT", "대학생"),
        ("NEWLYWED|GENERAL|DEFAULT", "신혼부부·한부모가족"),
    ]


def test_tier_number_with_dot_and_supply_marks(make_clause, make_document) -> None:
    """338 763: "3-1. 청년 > ■ 우선공급대상자·■ 일반공급대상자"는 경로 2개다."""
    path = ["3. 신청자격 및 입주자 선정방법", "3-1. 청년"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "자립준비", [*path, "■ 우선공급대상자 ( 자립준비청년 )"]),
        make_clause("C-aaaaaaaa-0002", "일반", [*path, "■ 일반공급대상자"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("경기행복주택 모집"))

    assert [(t.natural_key, t.source_label) for t in prep.apply_tracks] == [
        ("YOUTH|PRIORITY|DEFAULT", "청년"),
        ("YOUTH|GENERAL|DEFAULT", "청년"),
    ]


def test_axis_items_make_tracks(make_clause, make_document) -> None:
    """338 793: 공급 구분 아래 ①마다 경로다. 표 설명과 아래 항목이 있는 공급 구분 자체는 뺀다."""
    chapter = "5. 기본 입주자격"
    clauses = [
        make_clause("C-aaaaaaaa-0001", "소득", [chapter, "우선공급", "■ 신청가능 소득"]),
        make_clause("C-aaaaaaaa-0002", "철거민", [chapter, "우선공급", "① 철거민 등"]),
        make_clause("C-aaaaaaaa-0003", "청년", [chapter, "우선공급", "⑧ 청년", "• 무주택자"]),
        make_clause("C-aaaaaaaa-0004", "표", [chapter, "일반공급", "① 신혼부부 맞벌이 : 30%p"]),
        make_clause("C-aaaaaaaa-0005", "청년", [chapter, "일반공급", "① 청년"]),
        make_clause("C-aaaaaaaa-0006", "주거약자", [chapter, "주거약자용 주택공급", "■ 세부"]),
        make_clause("C-aaaaaaaa-0007", "점수", ["7. 입주자 선정방법", "■ 우선공급"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("통합공공임대 모집"))

    assert [(t.natural_key, t.source_label) for t in prep.apply_tracks] == [
        ("OTHER|PRIORITY|DEFAULT|철거민등", "철거민 등"),
        ("YOUTH|PRIORITY|DEFAULT", "청년"),
        ("YOUTH|GENERAL|DEFAULT", "청년"),
        ("OTHER|VULNERABLE|DEFAULT|주거약자용주택공급", "주거약자용 주택공급"),
    ]


def test_axis_title_with_mark_is_its_own_track(make_clause, make_document) -> None:
    """338 308340: "가. 일반공급(일반)"과 "나. 일반공급(주거약자)"는 경로 2개다."""
    chapter = "5. 입주자 선정"
    clauses = [
        make_clause("C-aaaaaaaa-0001", "일반", [chapter, "가. 일반공급(일반)"]),
        make_clause("C-aaaaaaaa-0002", "주거약자", [chapter, "나. 일반공급(주거약자)"]),
        make_clause("C-aaaaaaaa-0003", "점수", ["6. 선정기준", "일반공급 가점기준(주거약자 제외)"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("국민임대 모집"))

    assert [(t.applicant_type, t.supply_class, t.source_label) for t in prep.apply_tracks] == [
        (ApplicantType.GENERAL, SupplyClass.GENERAL, "일반공급(일반)"),
        (ApplicantType.GENERAL, SupplyClass.VULNERABLE, "일반공급(주거약자)"),
    ]


def test_method_title_with_parenthesized_tier_is_not_tier(make_clause, make_document) -> None:
    """510 든든 918: 괄호 안 「고령자 등 정보취약계층」과 신청 방법 제목은 계층이 아니다."""
    clauses = [
        make_clause("C-aaaaaaaa-0001", "무주택세대구성원", ["■ 신청자격"]),
        make_clause(
            "C-aaaaaaaa-0002",
            "우편으로 보낸다",
            ["■ 등기우편 신청 시 (65세 이상 고령자 등 정보취약계층)"],
        ),
        make_clause("C-aaaaaaaa-0003", "재청약", ["■ 공 급계층 재청약 가능"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("든든전세주택 입주자 모집"))

    assert [t.applicant_type for t in prep.apply_tracks] == [ApplicantType.GENERAL]


def test_three_level_numbered_tier(make_clause, make_document) -> None:
    """510 GH 경기행복: 「3-2-1. 청년」 세 단계 번호도 계층 제목이다."""
    path = ["3. 신청자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "청년", [*path, "3-2-1. 청년", "■ 일반공급대상자"]),
        make_clause("C-aaaaaaaa-0002", "고령자", [*path, "3-3. 고령자", "■ 일반공급대상자"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("경기행복주택 입주자 모집"))

    assert [t.applicant_type for t in prep.apply_tracks] == [
        ApplicantType.YOUTH,
        ApplicantType.ELDERLY,
    ]


def test_missing_tiers_when_tier_titles_are_not_headings(make_clause, make_document) -> None:
    """510 788: 계층 줄이 제목으로 잡히지 않으면 경로가 하나뿐이고, 없는 계층이 2종 이상이다."""
    path = ["3. 신청자격", "■ 일반공급대상자"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "3-1. 대학 생 ( 수원영통 , 화성동탄 )\n재학 중일 것", path),
        make_clause("C-aaaaaaaa-0002", "3-2-1. 청년 ( 수원영통 )\n19세 이상", path),
        make_clause("C-aaaaaaaa-0003", "3-4. 고령자\n65세 이상", path),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("경기행복주택 입주자 모집"))

    assert len(prep.apply_tracks) == 1
    assert list_missing_tiers(clauses, prep.apply_tracks) == ["ELDERLY", "STUDENT", "YOUTH"]


def test_document_score_and_phone_lines_are_not_tiers(make_clause, make_document) -> None:
    """551: 서류·가점 제목과 전화번호 줄은 대상 이름이 있어도 계층으로 세지 않는다."""
    path = ["3. 신청자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "19세 이상", [*path, "3-1 청년 계층"]),
        make_clause("C-aaaaaaaa-0002", "혼인 7년 이내", [*path, "3-2 신혼부부 계층"]),
        make_clause("C-aaaaaaaa-0003", "주민등록등본", [*path, "고령자 입증서류"]),
        make_clause("C-aaaaaaaa-0004", "자녀 수 3점", [*path, "대학생 가점"]),
        make_clause(
            "C-aaaaaaaa-0005",
            "3-3. 고령자 가점 배점표\n1600-1004 대학생 상담\n031-123-4567 고령자 문의",
            path,
        ),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("행복주택 입주자 모집"))

    assert [t.applicant_type for t in prep.apply_tracks] == [
        ApplicantType.YOUTH,
        ApplicantType.NEWLYWED,
    ]
    assert list_missing_tiers(clauses, prep.apply_tracks) == []


def test_no_missing_tiers_when_tracks_cover_tiers(make_clause, make_document) -> None:
    path = ["3. 신청자격"]
    clauses = [
        make_clause("C-aaaaaaaa-0001", "재학 중일 것", [*path, "3-1 대학생 계층"]),
        make_clause("C-aaaaaaaa-0002", "19세 이상", [*path, "3-2 청년 계층"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("행복주택 입주자 모집"))

    assert list_missing_tiers(clauses, prep.apply_tracks) == []


def test_unmarked_targets_under_supply_axis_are_tracks(make_clause, make_document) -> None:
    """511 992: 「우선공급 > 청년」처럼 공급구분 아래 기호 없는 대상 제목도 경로 항목이다."""
    chapter = "5. 입주자격 구분별 신청자격"
    clauses = [
        make_clause("C-aaaaaaaa-0001", "청년", [chapter, "우선공급", "청년"]),
        make_clause("C-aaaaaaaa-0002", "신혼", [chapter, "우선공급", "신혼부부ㆍ한부모가족"]),
        make_clause("C-aaaaaaaa-0003", "청년", [chapter, "일반공급", "청년"]),
        make_clause("C-aaaaaaaa-0004", "고령자", [chapter, "일반공급", "고령자"]),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("통합공공임대 입주자 모집"))

    assert [t.natural_key for t in prep.apply_tracks] == [
        "YOUTH|PRIORITY|DEFAULT",
        "NEWLYWED|PRIORITY|DEFAULT",
        "YOUTH|GENERAL|DEFAULT",
        "ELDERLY|GENERAL|DEFAULT",
    ]


def test_vulnerable_tier_keeps_supply_and_drops_unit_list(make_clause, make_document) -> None:
    """511 788: 「청년 ( 주거약자 )」 아래 일반공급대상자는 주거약자 경로다. 단지 목록은 지운다."""
    path = ["3. 신청자격"]
    clauses = [
        make_clause(
            "C-aaaaaaaa-0001",
            "청년",
            [*path, "3-2-1. 청년 ( 수원광교 , 안양관양 )", "■ 일반공급대상자"],
        ),
        make_clause(
            "C-aaaaaaaa-0002",
            "청년 주거약자",
            [*path, "3-2-2. 청년 ( 주거약자 )( 광교원천 , 수원당수 )", "■ 일반공급대상자"],
        ),
    ]
    prep = build_notice_prep(make_document(clauses), _meta("경기행복주택 입주자 모집"))

    assert [(t.natural_key, t.source_label) for t in prep.apply_tracks] == [
        ("YOUTH|GENERAL|DEFAULT", "청년"),
        ("YOUTH|VULNERABLE|DEFAULT", "청년 ( 주거약자 )"),
    ]
