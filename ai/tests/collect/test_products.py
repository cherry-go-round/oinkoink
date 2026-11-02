"""수집한 공고의 상품 정하기(294): 유형 코드 → 매핑 후보, 후보가 여럿이면 제목."""

from datetime import UTC, datetime

from oinkoink_ai.collect.models import CollectedNotice
from oinkoink_ai.collect.products import classify_product, normalize_name
from oinkoink_ai.schema.codes import Agency, CollectStatus, LegalType, SupplyFrame
from oinkoink_ai.store.collect_store import SupplyTypeMapping


def _mapping(key: str, name: str, upp: str, ais: str) -> SupplyTypeMapping:
    legal = LegalType(key.split("|")[1])
    return SupplyTypeMapping(
        supply_type_key=key,
        legal_type=legal,
        supply_type_name=name,
        supply_frame=SupplyFrame.UNIT,
        source_codes=[{"UPP_AIS_TP_CD": upp, "AIS_TP_CD": ais}],
    )


MAPPINGS = [
    _mapping("LH|NATIONAL|국민임대", "국민임대", "06", "07"),
    _mapping("LH|PURCHASE|일반매입임대", "일반 매입임대", "13", "26"),
    _mapping("LH|PURCHASE|청년매입임대", "청년 매입임대", "13", "26"),
    _mapping("LH|PURCHASE|신혼신생아매입임대Ⅰ", "신혼·신생아 매입임대Ⅰ", "13", "26"),
]


def _notice(title: str, upp: str, ais: str, agency: Agency = Agency.LH) -> CollectedNotice:
    return CollectedNotice(
        agency=agency,
        source_notice_id="2015122300020842",
        title=title,
        post_url=None,
        posted_on=None,
        collected_at=datetime(2026, 11, 1, tzinfo=UTC),
        collect_status=CollectStatus.COMPLETE,
        files=[],
        listing={"UPP_AIS_TP_CD": upp, "AIS_TP_CD": ais},
    )


def test_single_code_match_needs_no_title() -> None:
    mapping = classify_product(_notice("남양주 별내 A1 입주자 모집", "06", "07"), MAPPINGS)
    assert mapping is not None and mapping.supply_type_key == "LH|NATIONAL|국민임대"


def test_shared_code_is_split_by_title() -> None:
    title = "[제주지역본부-제주시] 청년 매입임대주택 예비입주자 모집 공고"
    mapping = classify_product(_notice(title, "13", "26"), MAPPINGS)
    assert mapping is not None and mapping.supply_type_key == "LH|PURCHASE|청년매입임대"

    title = "2026년 신혼·신생아 매입임대Ⅰ 입주자 모집"
    mapping = classify_product(_notice(title, "13", "26"), MAPPINGS)
    assert mapping is not None and mapping.supply_type_key == "LH|PURCHASE|신혼신생아매입임대Ⅰ"


def test_unclassified_when_title_names_none_or_code_unknown() -> None:
    assert classify_product(_notice("매입임대주택 입주자 모집", "13", "26"), MAPPINGS) is None
    assert classify_product(_notice("국민임대 모집", "06", "99"), MAPPINGS) is None
    assert classify_product(_notice("국민임대 모집", "06", "07", Agency.SH), MAPPINGS) is None


def test_normalize_name_drops_spaces_dots_brackets_and_housing_word() -> None:
    assert normalize_name("행복주택(신혼희망) · 청년") == "행복신혼희망청년"
    assert normalize_name("신혼·신생아 매입임대주택Ⅰ") == normalize_name("신혼·신생아 매입임대Ⅰ")


SH_MAPPINGS = [
    SupplyTypeMapping("SH|HAPPY|행복주택", LegalType.HAPPY, "행복주택", SupplyFrame.COMPLEX,
                      [{"splyTy": "07"}]),
    SupplyTypeMapping("SH|PURCHASE|청년매입임대", LegalType.PURCHASE, "청년 매입임대",
                      SupplyFrame.UNIT, [{"splyTy": "04"}]),
    SupplyTypeMapping("SH|PURCHASE|신혼신생아매입임대Ⅰ", LegalType.PURCHASE,
                      "신혼·신생아 매입임대Ⅰ", SupplyFrame.UNIT, [{"splyTy": "04"}]),
]  # fmt: skip


def _sh_notice(title: str, supply_type: str) -> CollectedNotice:
    notice = _notice(title, "", "", Agency.SH)
    return CollectedNotice(**{**notice.__dict__, "listing": {"splyTy": supply_type}})


def test_sh_board_filter_code_and_title() -> None:
    """SH는 게시판 필터 코드(splyTy). 04는 상품이 여럿이라 제목으로 가른다(295)."""
    happy = classify_product(_sh_notice("2026년 2차 행복주택 입주자 모집공고", "07"), SH_MAPPINGS)
    assert happy is not None and happy.supply_type_key == "SH|HAPPY|행복주택"
    title = "2026년 하반기 신혼·신생아 매입임대주택Ⅰ 입주자 모집공고(2026.09.30.)"
    newlywed = classify_product(_sh_notice(title, "04"), SH_MAPPINGS)
    assert newlywed is not None and newlywed.supply_type_key == "SH|PURCHASE|신혼신생아매입임대Ⅰ"
    assert classify_product(_sh_notice("구로구 도전숙 잔여세대 모집", "04"), SH_MAPPINGS) is None
    assert classify_product(_sh_notice("재개발임대주택 일반모집", "23"), SH_MAPPINGS) is None


GH_MAPPINGS = [
    SupplyTypeMapping("GH|HAPPY|경기행복주택", LegalType.HAPPY, "경기행복주택", SupplyFrame.COMPLEX,
                      [{"bizTyNm": "행복주택"}]),
    SupplyTypeMapping("GH|INTEGRATED|통합공공임대", LegalType.INTEGRATED, "통합공공임대",
                      SupplyFrame.COMPLEX, [{"bizTyNm": "통합공공임대"}]),
]  # fmt: skip


def _gh_notice(title: str, biz_type: str) -> CollectedNotice:
    notice = _notice(title, "", "", Agency.GH)
    return CollectedNotice(**{**notice.__dict__, "listing": {"bizTyNm": biz_type}})


def test_gh_list_type_name() -> None:
    """GH는 목록 행의 유형 이름(bizTyNm). 매핑에 없는 공공임대는 미분류다(296)."""
    happy = classify_product(_gh_notice("연천BIX 입주자 추가모집 공고", "행복주택"), GH_MAPPINGS)
    assert happy is not None and happy.supply_type_key == "GH|HAPPY|경기행복주택"
    integrated = classify_product(
        _gh_notice("(최초) 다산지금A3 모집 공고", "통합공공임대"), GH_MAPPINGS
    )
    assert integrated is not None and integrated.supply_type_key == "GH|INTEGRATED|통합공공임대"
    assert classify_product(_gh_notice("10년 공공임대 모집공고", "공공임대"), GH_MAPPINGS) is None
