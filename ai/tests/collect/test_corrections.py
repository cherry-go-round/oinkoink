"""정정·취소 게시글 제목 규칙(367)."""

import pytest

from oinkoink_ai.collect.corrections import (
    PostKind,
    find_original,
    normalize_notice_name,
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
