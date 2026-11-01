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


def test_normalize_name_drops_spaces_dots_and_brackets() -> None:
    assert normalize_name("행복주택(신혼희망) · 청년") == "행복주택신혼희망청년"
