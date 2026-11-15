"""단지 위치 재사용 때 시설 다시 구하기와 `refresh_nearby`(520).

DB 대신 가짜 연결과 저장 함수를 쓴다.
"""

from collections import Counter
from contextlib import contextmanager
from typing import Any

import pytest

from oinkoink_ai.collect.models import ComplexInfo
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.geo.client import NearbyCategory, NearbyPlace
from oinkoink_ai.geo.houses import HouseAddress
from oinkoink_ai.geo.locate import NEARBY_CATEGORIES, ComplexLocation, LocateStatus
from oinkoink_ai.store.complex_store import LocatedComplex, RecruitUnitPlace
from oinkoink_ai.worker import complexes

GURI = ComplexInfo("구리갈매 S1", "경기도 구리시 갈매동", "갈매중앙로25", "481", "")
OLD_NEARBY = {"radius_m": 1000, "categories": [{"code": "SW8", "label": "지하철역", "count": 0}]}
CURRENT_NEARBY = {
    "radius_m": 1000,
    "categories": [{"code": code, "label": label, "count": 0} for code, label in NEARBY_CATEGORIES],
}


class FakeGeo:
    def __init__(self, *, nearby: bool = True, fail_at: float | None = None):
        self.has_nearby = nearby
        self.has_bus = False
        self.fail_at = fail_at
        self.calls: list[tuple[float, str]] = []

    def fetch_nearby_places(self, latitude, longitude, category, radius_m, size):
        self.calls.append((latitude, category))
        if latitude == self.fail_at:
            raise ExternalServiceError("kakao", "카카오 오류", status_code=500, retryable=True)
        return NearbyCategory(1, [NearbyPlace(f"{category} 시설", 100, latitude, longitude)])


@contextmanager
def _fake_connect():
    yield object()


def _patch_store(monkeypatch: pytest.MonkeyPatch, **values: Any) -> dict[str, list[Any]]:
    saved: dict[str, list[Any]] = {"locations": [], "updates": []}
    monkeypatch.setattr(complexes, "find_complex_location", lambda conn, a, d: values.get("known"))
    monkeypatch.setattr(
        complexes,
        "save_notice_complexes",
        lambda conn, version, infos, locations: saved["locations"].extend(locations),
    )
    monkeypatch.setattr(complexes, "list_located_complexes", lambda conn: values.get("rows", []))
    monkeypatch.setattr(
        complexes,
        "update_complex_nearby",
        lambda conn, row_id, nearby: saved["updates"].append((row_id, nearby)),
    )
    return saved


def _codes(nearby: dict[str, Any]) -> list[str]:
    return [c["code"] for c in nearby["categories"]]


def test_reused_location_with_old_nearby_refreshes_only_nearby(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    known = ComplexLocation(LocateStatus.LOCATED, "도로명", "지번", 37.6, 127.1, OLD_NEARBY)
    saved = _patch_store(monkeypatch, known=known)
    geo = FakeGeo()

    counts = complexes.update_notice_complexes(_fake_connect, geo, "NV-1", [GURI])

    (location,) = saved["locations"]
    assert (location.latitude, location.road_address) == (37.6, "도로명")
    assert _codes(location.nearby) == [code for code, _ in NEARBY_CATEGORIES]
    assert counts["reused"] == 1 and counts["nearby_refreshed"] == 1
    assert len(geo.calls) == len(NEARBY_CATEGORIES)


def test_reused_location_keeps_nearby_when_current_or_no_kakao(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    current = ComplexLocation(LocateStatus.LOCATED, "", "", 37.6, 127.1, CURRENT_NEARBY)
    saved = _patch_store(monkeypatch, known=current)
    geo = FakeGeo()
    complexes.update_notice_complexes(_fake_connect, geo, "NV-1", [GURI])
    assert saved["locations"] == [current] and geo.calls == []

    old = ComplexLocation(LocateStatus.LOCATED, "", "", 37.6, 127.1, OLD_NEARBY)
    saved = _patch_store(monkeypatch, known=old)
    complexes.update_notice_complexes(_fake_connect, FakeGeo(nearby=False), "NV-1", [GURI])
    assert saved["locations"] == [old]


def test_reused_location_keeps_old_nearby_on_error(monkeypatch: pytest.MonkeyPatch) -> None:
    old = ComplexLocation(LocateStatus.LOCATED, "", "", 37.6, 127.1, OLD_NEARBY)
    saved = _patch_store(monkeypatch, known=old)

    complexes.update_notice_complexes(_fake_connect, FakeGeo(fail_at=37.6), "NV-1", [GURI])

    assert saved["locations"] == [old]


def test_refresh_nearby_updates_only_old_rows_and_skips_failures(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    rows = [
        LocatedComplex(1, 37.1, 127.0, OLD_NEARBY),
        LocatedComplex(2, 37.2, 127.0, CURRENT_NEARBY),
        LocatedComplex(3, 37.3, 127.0, OLD_NEARBY),
        LocatedComplex(4, 37.4, 127.0, {}),
    ]
    saved = _patch_store(monkeypatch, rows=rows)

    counts = complexes.refresh_nearby(_fake_connect, FakeGeo(fail_at=37.3))

    assert counts == Counter({"refreshed": 2, "current": 1, "failed": 1})
    assert [row_id for row_id, _ in saved["updates"]] == [1, 4]
    assert _codes(saved["updates"][0][1]) == [code for code, _ in NEARBY_CATEGORIES]


def test_refresh_nearby_needs_kakao_key(monkeypatch: pytest.MonkeyPatch) -> None:
    _patch_store(monkeypatch)
    with pytest.raises(ValueError, match="KAKAO_REST_API_KEY"):
        complexes.refresh_nearby(_fake_connect, FakeGeo(nearby=False))


def test_refresh_nearby_adds_bus_when_not_checked_yet(monkeypatch: pytest.MonkeyPatch) -> None:
    checked = {**CURRENT_NEARBY, "bus_checked": True}
    rows = [
        LocatedComplex(1, 37.1, 127.0, CURRENT_NEARBY, "경기도 구리시 갈매중앙로 25"),
        LocatedComplex(2, 37.2, 127.0, checked, "서울특별시 강동구 고덕로98길 101"),
    ]
    saved = _patch_store(monkeypatch, rows=rows)
    geo = BusGeo()

    counts = complexes.refresh_nearby(_fake_connect, geo)

    assert counts == Counter({"refreshed": 1, "current": 1})
    ((row_id, nearby),) = saved["updates"]
    assert row_id == 1 and nearby["bus_checked"] is True
    assert geo.bus_calls == [False]


class BusGeo(FakeGeo):
    def __init__(self) -> None:
        super().__init__()
        self.has_bus = True
        self.bus_calls: list[bool] = []

    def fetch_bus_stops(self, latitude, longitude, *, seoul, radius_m):
        self.bus_calls.append(seoul)
        return []


def test_house_complexes_skip_version_with_complexes(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(complexes, "has_notice_complexes", lambda conn, version: True)
    monkeypatch.setattr(
        complexes, "list_house_addresses", lambda conn, version: pytest.fail("주택을 읽으면 안 됨")
    )

    counts = complexes.update_house_complexes(_fake_connect, FakeGeo(), "NV-LH-1-1")

    assert counts == Counter({"existing": 1})


def test_house_complexes_locate_buildings(monkeypatch: pytest.MonkeyPatch) -> None:
    houses = [
        HouseAddress("부산광역시 수영구 연수로392번가길 17-1, 6통 4반 (광안동)", None),
        HouseAddress("부산광역시 수영구 연수로392번가길 17-1, 6통 4반 (광안동)", None),
        HouseAddress("부산광역시 금정구 청룡예전로 8-11(청룡동) 에스에이치빌", "에스에이치빌"),
    ]
    monkeypatch.setattr(complexes, "has_notice_complexes", lambda conn, version: False)
    monkeypatch.setattr(complexes, "list_house_addresses", lambda conn, version: houses)
    calls = []

    def update(connect, geo, version, buildings):
        calls.append((version, buildings))
        return Counter({"located": len(buildings)})

    monkeypatch.setattr(complexes, "update_notice_complexes", update)

    counts = complexes.update_house_complexes(_fake_connect, FakeGeo(), "NV-LH-1-1")

    assert calls == [
        (
            "NV-LH-1-1",
            [
                ComplexInfo("", "부산광역시 수영구 연수로392번가길 17-1", "", "", ""),
                ComplexInfo("에스에이치빌", "부산광역시 금정구 청룡예전로 8-11", "", "", ""),
            ],
        )
    ]
    assert counts == Counter({"located": 2, "buildings": 2})


def test_house_complexes_without_houses_do_nothing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(complexes, "has_notice_complexes", lambda conn, version: False)
    monkeypatch.setattr(complexes, "list_house_addresses", lambda conn, version: [])
    monkeypatch.setattr(
        complexes, "update_notice_complexes", lambda *args: pytest.fail("부르면 안 됨")
    )

    assert complexes.update_house_complexes(_fake_connect, FakeGeo(), "NV-LH-1-1") == Counter()


SEOUL = "서울특별시"


class FakeSHFinder:
    def __init__(self, rows: dict[str, Any]):
        self.rows = rows

    def find_complex(self, unit):
        found = self.rows.get(unit.name)
        if isinstance(found, Exception):
            raise found
        return found


def test_sh_complexes_use_houseinfo_address(monkeypatch: pytest.MonkeyPatch) -> None:
    units = [
        RecruitUnitPlace("강동리엔파크 11단지", SEOUL, "강동구"),
        RecruitUnitPlace("강동리엔파크 11단지 (2)", SEOUL, "강동구"),
        RecruitUnitPlace("고덕온빛채", SEOUL, "강동구"),
        RecruitUnitPlace("서초선포레", SEOUL, "서초구"),
    ]
    rows = {
        "강동리엔파크 11단지": {
            "nm": "강동리엔파크 11단지",
            "addr": "서울특별시 강동구 고덕로98길 101",
        },
        "강동리엔파크 11단지 (2)": {
            "nm": "강동리엔파크  11단지",
            "addr": "서울특별시 강동구 고덕로98길 101 ",
        },
        "서초선포레": ExternalServiceError("sh", "SH 오류", status_code=500, retryable=True),
    }
    monkeypatch.setattr(complexes, "has_notice_complexes", lambda conn, version: False)
    monkeypatch.setattr(complexes, "list_recruit_unit_places", lambda conn, version: units)
    calls = []

    def update(connect, geo, version, found):
        calls.append(found)
        return Counter({"located": len(found)})

    monkeypatch.setattr(complexes, "update_notice_complexes", update)

    counts = complexes.update_sh_complexes(
        _fake_connect, FakeGeo(), FakeSHFinder(rows), "NV-SH-1-1"
    )

    assert calls == [
        [ComplexInfo("강동리엔파크 11단지", "서울특별시 강동구 고덕로98길 101", "", "", "")]
    ]
    assert counts == Counter(
        {"units": 4, "unmatched": 1, "errors": 1, "located": 1, "buildings": 1}
    )


def test_sh_complexes_skip_existing_and_empty(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(complexes, "has_notice_complexes", lambda conn, version: True)

    assert complexes.update_sh_complexes(
        _fake_connect, FakeGeo(), FakeSHFinder({}), "NV-SH-1-1"
    ) == Counter({"existing": 1})

    monkeypatch.setattr(complexes, "has_notice_complexes", lambda conn, version: False)
    monkeypatch.setattr(complexes, "list_recruit_unit_places", lambda conn, version: [])
    monkeypatch.setattr(
        complexes, "update_notice_complexes", lambda *a: pytest.fail("부르면 안 됨")
    )

    assert (
        complexes.update_sh_complexes(_fake_connect, FakeGeo(), FakeSHFinder({}), "NV-SH-1-1")
        == Counter()
    )


def test_sh_complexes_fall_back_to_road_address_in_unit_name(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """SH주택정보에 없는 주택 묶음 모집단위는 이름 속 도로명주소로 단지가 된다(814)."""
    units = [
        RecruitUnitPlace("구로구 도전숙 (경인로 70)", SEOUL, "구로구"),
        RecruitUnitPlace("삼양로 123길 40-8 해피하우스 402호", SEOUL, "강북구"),
        RecruitUnitPlace("삼양로 123길 40-8 해피하우스 403호", SEOUL, "강북구"),
        RecruitUnitPlace("인수봉로 72길 15-18 해피하우스", None, "강북구"),
        RecruitUnitPlace("정릉 희망하우징", SEOUL, "성북구"),
    ]
    monkeypatch.setattr(complexes, "has_notice_complexes", lambda conn, version: False)
    monkeypatch.setattr(complexes, "list_recruit_unit_places", lambda conn, version: units)
    calls = []

    def update(connect, geo, version, found):
        calls.append(found)
        return Counter({"located": len(found)})

    monkeypatch.setattr(complexes, "update_notice_complexes", update)

    counts = complexes.update_sh_complexes(
        _fake_connect, FakeGeo(), FakeSHFinder({}), "NV-SH-311962-1"
    )

    assert calls == [
        [
            ComplexInfo("구로구 도전숙 (경인로 70)", "서울특별시 구로구 경인로 70", "", "", ""),
            ComplexInfo(
                "삼양로 123길 40-8 해피하우스 402호",
                "서울특별시 강북구 삼양로 123길 40-8",
                "",
                "",
                "",
            ),
            ComplexInfo("인수봉로 72길 15-18 해피하우스", "강북구 인수봉로 72길 15-18", "", "", ""),
        ]
    ]
    assert counts == Counter(
        {"units": 5, "from_name": 4, "unmatched": 1, "located": 3, "buildings": 3}
    )
