"""정정·취소 게시글 제목 규칙(367·368)."""

from datetime import date

import pytest

from oinkoink_ai.collect.corrections import (
    PostKind,
    find_original,
    is_same_notice,
    normalize_notice_name,
    read_notice_date,
    read_post_kind,
)

ORIGINAL = "[인천지역본부] 일반 매입임대주택 입주자 모집 공고(인천,부천)"
PRODUCT = "LH|PURCHASE|일반매입임대"


@pytest.mark.parametrize(
    ("title", "kind"),
    [
        (f"[정정공고]{ORIGINAL}", PostKind.CORRECTION),
        (f" (정정 공고) {ORIGINAL}", PostKind.CORRECTION),
        (f"【정정공고】{ORIGINAL}", PostKind.CORRECTION),
        (f"[정정공고][정정공고]{ORIGINAL}", PostKind.CORRECTION),
        (f"[취소공고]{ORIGINAL}", PostKind.CANCELLATION),
        (ORIGINAL, PostKind.ORIGINAL),
        # 표시가 맨 앞이 아니거나 낱말만 있으면 원공고다(정정 계약·수정구 등은 368에서 다룬다)
        (f"{ORIGINAL} [정정공고]", PostKind.ORIGINAL),
        ("[인천지역본부] 정정공고 안내", PostKind.ORIGINAL),
    ],
)
def test_read_post_kind(title: str, kind: PostKind) -> None:
    assert read_post_kind(title) is kind


def test_normalize_drops_every_marker_and_evens_spacing() -> None:
    assert normalize_notice_name(f"[정정공고] [정정공고]  {ORIGINAL} ") == ORIGINAL
    assert normalize_notice_name("【정정공고】[인천지역본부]  행복주택 （A1） 모집") == (
        "[인천지역본부] 행복주택 (A1) 모집"
    )


@pytest.mark.parametrize(
    "dated",
    [
        "[정정공고]평택시.안성시 지역 10년 공공임대주택[리츠] 예비입주자 모집공고(2026.11.05)",
        "평택시.안성시 지역 10년 공공임대주택[리츠] 예비입주자 모집공고(2026. 10. 21.)",
        "평택시.안성시 지역 10년 공공임대주택[리츠] 예비입주자 모집공고 (26.10.21.공고)",
    ],
)
def test_normalize_drops_notice_date(dated: str) -> None:
    """정정 글은 원공고와 다른 날짜를 단다(LH 0000061206). 날짜 괄호를 떼고 비교한다."""
    expected = "평택시.안성시 지역 10년 공공임대주택[리츠] 예비입주자 모집공고"
    assert normalize_notice_name(dated) == expected


def test_normalize_keeps_non_date_parentheses() -> None:
    assert normalize_notice_name("일반 매입임대 모집(인천,부천)") == "일반 매입임대 모집(인천,부천)"
    assert normalize_notice_name("2026년 1차 매입임대(2026)") == "2026년 1차 매입임대(2026)"


def test_find_original_needs_same_name_and_product() -> None:
    candidates = [
        ("A", ORIGINAL, PRODUCT),
        ("B", ORIGINAL.replace("인천지역본부", "경기남부지역본부"), PRODUCT),  # 지역이 다르다
        ("C", ORIGINAL, "LH|PURCHASE|청년매입임대"),  # 상품이 다르다
        ("D", "[인천지역본부] 2026년 2차 일반 매입임대주택 입주자 모집 공고", PRODUCT),
    ]
    name = normalize_notice_name(f"[정정공고]{ORIGINAL}")
    assert find_original(name, PRODUCT, candidates) == "A"


def test_find_original_gives_up_when_two_match() -> None:
    candidates = [("A", ORIGINAL, PRODUCT), ("B", f"[정정공고]{ORIGINAL}", PRODUCT)]
    assert find_original(normalize_notice_name(ORIGINAL), PRODUCT, candidates) is None
    assert find_original(normalize_notice_name(ORIGINAL), PRODUCT, []) is None


# ---- SH 제목(368, 307 때 받은 2024-11~2026-11 게시판 목록) ----


@pytest.mark.parametrize(
    ("title", "kind"),
    [
        ("[정정] 2025년 1차 행복주택 입주자 모집공고 (2025. 4. 25. 공고)", PostKind.CORRECTION),
        ("[정정]2025년 3차 행복주택 입주자 모집공고(2025.12.31.공고)", PostKind.CORRECTION),
        ("[수정] 2026년 사당동 공공원룸 잔여세대 입주자모집공고(26. 1.30.)", PostKind.CORRECTION),
        ("(수정) 2026년 2차 장기미임대 매입임대주택 입주자모집공고(2026. 8. 28.)",
         PostKind.CORRECTION),
        ("[정정_배점표 등 수정] 2025년 미리내집 연계형 공공한옥 입주자 모집공고(2025. 12. 30.)",
         PostKind.CORRECTION),
        ("[재정정_배점표및24년출생자녀등수정]2025년 제2-1차 미리내집(신혼신생아 매입임대주택2) "
         "입주자모집정정공고", PostKind.CORRECTION),
        ("2025년 1차 청년 매입임대주택 입주자모집공고(2025. 6. 27.) (수정)", PostKind.CORRECTION),
        ("2025년 창동 아우르네빌리지 입주자 모집공고(일자리연계형 지원주택, 2025. 2. 21. 공고) "
         ": 신청기간 연장", PostKind.CORRECTION),
        ("2026년 1차 일반주택형 미리내집(신혼신생아매입임대주택Ⅱ) 입주자 모집공고(2026.08.14.) "
         "주택정보 추가", PostKind.MARKED),
        ("[변경] 2026년 국민임대주택 입주자 모집공고", PostKind.MARKED),
        ("[취소] 2026년 국민임대주택 입주자 모집공고", PostKind.CANCELLATION),
        # 공고명 안의 낱말은 표시가 아니다
        ("2026년 수정구 행복주택 입주자 모집공고", PostKind.ORIGINAL),
        ("2026년 여수수정 공공임대 수정계약 안내", PostKind.ORIGINAL),
        ("2026년 2차 희망하우징(공공기숙사) 입주자 모집공고(2026. 9. 17.)", PostKind.ORIGINAL),
    ],
)  # fmt: skip
def test_read_post_kind_sh(title: str, kind: PostKind) -> None:
    assert read_post_kind(title) is kind


@pytest.mark.parametrize(
    ("correction", "original"),
    [
        ("[수정] 2026년 사당동 공공원룸 잔여세대 입주자모집공고(26. 1.30.)",
         "2026년 사당동 공공원룸 잔여세대 입주자모집공고(26. 1.30.)"),
        ("(수정) 2026년 1~2인가구를 위한 도시형생활주택(건설형원룸) 잔여세대 입주자 모집공고"
         "(26. 8. 5.)",
         "2026년 1~2인가구를 위한 도시형생활주택(건설형원룸) 잔여세대 입주자 모집공고(26. 8. 5.)"),
        ("[재정정_배점표및24년출생자녀등수정]2025년 제2-1차 미리내집(신혼신생아 매입임대주택2) "
         "입주자모집정정공고", "2025년 제2-1차 미리내집(신혼신생아 매입임대주택2) 입주자모집공고"),
        ("2025년 창동 아우르네빌리지 입주자 모집공고(일자리연계형 지원주택, 2025. 2. 21. 공고) "
         ": 신청기간 연장", "2025년 창동 아우르네빌리지 입주자 모집공고(일자리연계형 지원주택, "
         "2025. 2. 21. 공고)"),
        ("2025년 1차 청년 매입임대주택 입주자모집공고(2025. 6. 27.) (수정)",
         "2025년 1차 청년 매입임대주택 입주자모집공고(2025.06.27)"),
    ],
)  # fmt: skip
def test_sh_correction_matches_its_original(correction: str, original: str) -> None:
    assert is_same_notice(correction, original)
    assert find_original(correction, PRODUCT, [("A", original, PRODUCT)]) == "A"


@pytest.mark.parametrize(
    ("correction", "other"),
    [
        # 차수가 다르다(SH 310107 · 301759)
        ("(수정) 2026년 2차 장기미임대 매입임대주택 입주자모집공고(2026. 8. 28.)",
         "2026년 1차 장기미임대 매입임대주택 입주자모집공고(2026.02.27.)"),
        # 이름이 같아도 공고일이 다르다(다른 해의 같은 이름 잔여세대 공고)
        ("[수정] 사당동 공공원룸 잔여세대 입주자모집공고(26. 1.30.)",
         "사당동 공공원룸 잔여세대 입주자모집공고(25. 6.26.)"),
        # 동네 이름이 다르다
        ("[수정] 2026년 화곡동 청년 협동조합주택 잔여세대 입주자 모집공고(2026. 6. 24.)",
         "2026년 가양동 육아 협동조합주택 잔여세대 입주자 모집공고(2026. 6. 24.)"),
    ],
)  # fmt: skip
def test_sh_correction_does_not_match_other_notice(correction: str, other: str) -> None:
    assert not is_same_notice(correction, other)
    assert find_original(correction, PRODUCT, [("A", other, PRODUCT)]) is None


def test_dated_leading_correction_mark_matches_earlier_correction() -> None:
    """757 LH 창녕영산: 「('26.10.21. 정정)」은 정정 표시이고 그 날짜는 공고일이 아니다."""
    earlier = "[정정공고](정정) 창녕영산 1BL 행복주택 예비입주자 모집 공고 ('26.10.07. 공고)"
    later = (
        "[정정공고]('26.10.21. 정정) 창녕영산 1BL 행복주택 예비입주자 모집 공고 ('26.10.07. 공고)"
    )
    product = "LH|HAPPY|행복주택"

    assert read_post_kind("('26.10.21. 정정) 창녕영산 1BL 행복주택") == PostKind.CORRECTION
    assert normalize_notice_name(later) == normalize_notice_name(earlier)
    assert read_notice_date(later) == date(2026, 10, 7)
    assert find_original(later, product, [("63", earlier, product)]) == "63"


def test_dated_leading_bracket_without_mark_stays() -> None:
    """날짜가 앞에 있어도 표시 낱말이 없는 괄호는 공고명에 남는다."""
    title = "(26.10.21. 인천지역본부) 일반 매입임대주택 입주자 모집 공고"

    assert read_post_kind(title) == PostKind.ORIGINAL
    assert normalize_notice_name(title).startswith("(26.10.21. 인천지역본부)")


def test_read_notice_date() -> None:
    assert read_notice_date("모집공고(26. 1.30.)") == date(2026, 1, 30)
    assert read_notice_date("모집공고 (2025. 4. 25. 공고)") == date(2025, 4, 25)
    assert read_notice_date("모집공고(2025.12.31.공고)") == date(2025, 12, 31)
    assert read_notice_date("2026년 1차 모집공고") is None
    assert read_notice_date("모집공고(2026.13.40)") is None
