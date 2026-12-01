"""갈라진 모집단위 합치기(782). 이름은 11/15 서버 현재 공고에서 본 엇갈린 모양이다."""

from typing import Any

from oinkoink_ai.schema.models import RecruitUnit, RentCondition, SupplyAllocation
from oinkoink_ai.worker.unit_merge import merge_split_recruit_units

VID = "NV-M08-1"


def _unit(unit_id: str, name: str, sigungu: str | None = None) -> RecruitUnit:
    return RecruitUnit.model_validate(
        {
            "notice_version_id": VID,
            "recruit_group_id": "RG-M08-1",
            "recruit_unit_id": unit_id,
            "unit_kind": "COMPLEX",
            "name": name,
            "sigungu": sigungu,
            "criteria_group": "DEFAULT",
            "natural_key": f"{name}|{sigungu or '-'}",
            "evidence_clause_ids": ["C-b40127b8-0016"],
        }
    )


def _allocation(unit: RecruitUnit, house_type: str) -> SupplyAllocation:
    return SupplyAllocation.model_validate(
        {
            "notice_version_id": VID,
            "supply_allocation_id": f"SA-{unit.recruit_unit_id}-{len(house_type)}",
            "recruit_unit_id": unit.recruit_unit_id,
            "house_type": house_type,
            "apply_track_id": "AT-M08-youth-general",
            "units": 10,
            "evidence_clause_ids": ["C-b40127b8-0016"],
            "natural_key": f"{unit.natural_key}|{house_type}|YOUTH",
        }
    )


def _rent(unit: RecruitUnit, house_type: str | None, **amounts: Any) -> RentCondition:
    values = {"deposit": 22_320_000, "monthly_rent": 94_860, **amounts}
    return RentCondition.model_validate(
        {
            "notice_version_id": VID,
            "rent_condition_id": f"RC-{unit.recruit_unit_id}-{house_type}-{values['deposit']}",
            "attach_kind": "HOUSE_TYPE",
            "recruit_unit_id": unit.recruit_unit_id,
            "house_type": house_type,
            "applies_if_key": "ALL",
            "rent_structure": "DEPOSIT_MONTHLY",
            "value_status": "PRESENT",
            "amount_basis_date": "2026-10-02",
            "evidence_clause_ids": ["C-b40127b8-0020"],
            "natural_key": f"{unit.natural_key}|{house_type or '-'}|ALL",
            **values,
        }
    )


def test_same_name_units_merge_into_the_allocated_one() -> None:
    # 원주(21011): 「원주태장5|원주시」(배정) ↔ 「원주태장5|-」(임대조건)
    kept, removed = _unit("RU-a", "원주태장5", "원주시"), _unit("RU-b", "원주태장5")
    merged = merge_split_recruit_units(
        [kept, removed], [_allocation(kept, "23")], [_rent(removed, "23")]
    )

    assert [u.recruit_unit_id for u in merged.recruit_units] == ["RU-a"]
    assert [(r.recruit_unit_id, r.natural_key) for r in merged.rent_conditions] == [
        ("RU-a", "원주태장5|원주시|23|ALL")
    ]
    assert merged.supply_allocations == [_allocation(kept, "23")]


def test_second_rent_unit_with_other_columns_also_moves() -> None:
    # 평택안성(61206): 같은 단지의 임대조건이 두 모집단위에 칸을 나눠 실렸다
    kept = _unit("RU-a", "소사벌 B-2")
    conversion = _unit("RU-b", "소사벌B-2")
    rent = _unit("RU-c", "평택소사벌7 (B-2BL)")
    empty = _unit("RU-d", "평택소사벌7 (B-2BL)")
    merged = merge_split_recruit_units(
        [kept, conversion, rent, empty],
        [_allocation(kept, "074.8500A")],
        [
            _rent(conversion, "074.8500A", deposit=None, monthly_rent=None,
                  max_conversion_deposit=87_000_000),
            _rent(rent, "074.8500A", deposit=67_980_000, monthly_rent=607_700),
        ],
    )  # fmt: skip

    assert [u.recruit_unit_id for u in merged.recruit_units] == ["RU-a"]
    assert {r.recruit_unit_id for r in merged.rent_conditions} == {"RU-a"}
    assert len(merged.rent_conditions) == 2


def test_identical_second_rent_unit_is_deleted() -> None:
    # 같은 행이 다른 이름 모집단위에 한 번 더 실렸으면 지운다.
    # 같은 이름 둘이면 어느 쪽인지 몰라 합치지 않는다
    kept, first, second = (
        _unit("RU-a", "밀양 가곡1", "밀양시"),
        _unit("RU-b", "밀양 가곡1"),
        _unit("RU-c", "가곡1 (밀양)"),
    )
    merged = merge_split_recruit_units(
        [kept, first, second], [_allocation(kept, "26")], [_rent(first, "26"), _rent(second, "26")]
    )

    assert [u.recruit_unit_id for u in merged.recruit_units] == ["RU-a"]
    assert len(merged.rent_conditions) == 1
    assert any("겹친 임대조건 지움" in mark for mark in merged.marks)


def test_ambiguous_or_unrelated_names_stay_apart() -> None:
    # GH-839: 두 단지를 한 이름에 쓴 임대조건 모집단위. 평창(993): 이름이 전혀 다르다
    gwanyang, jinan = _unit("RU-a", "안양 관양"), _unit("RU-b", "화성 진안2")
    combined = _unit("RU-c", "안양 관양 화성 진안2")
    elderly, pyeongchang = _unit("RU-d", "고령자복지주택"), _unit("RU-e", "평창군", "평창군")
    units = [gwanyang, jinan, combined]
    merged = merge_split_recruit_units(
        units,
        # 진안2는 주택형이 달라도(17) 이름으로 같은 모집단위를 고르므로 관양도 합치지 않는다
        [_allocation(gwanyang, "36"), _allocation(jinan, "17")],
        [_rent(combined, "36A")],
    )
    alone = merge_split_recruit_units(
        [elderly, pyeongchang], [_allocation(elderly, "31B")], [_rent(pyeongchang, "31B,S")]
    )

    assert merged.recruit_units == units and merged.marks == []
    assert len(alone.recruit_units) == 2 and alone.marks == []


def test_names_match_but_house_types_differ() -> None:
    kept, other = _unit("RU-a", "익산 부송1", "익산시"), _unit("RU-b", "익산 부송1")
    merged = merge_split_recruit_units(
        [kept, other], [_allocation(kept, "26.37")], [_rent(other, "44A")]
    )

    assert len(merged.recruit_units) == 2 and merged.marks == []


def test_name_only_merge_needs_full_name() -> None:
    # 주택형으로 확인할 수 없으면(SH 희망하우징 「원룸형」·「-」) 전체 이름이 맞을 때만 합친다
    kept, removed = _unit("RU-a", "정릉 희망하우징", "성북구"), _unit("RU-b", "정릉 희망하우징")
    merged = merge_split_recruit_units(
        [kept, removed], [_allocation(kept, "원룸형 인실1 남성")], [_rent(removed, None)]
    )

    assert [u.recruit_unit_id for u in merged.recruit_units] == ["RU-a"]


def test_empty_same_name_unit_is_deleted_and_kept_ids_are_respected() -> None:
    # 안성공도(GH-843): 합친 뒤 남은 빈 모집단위는 지운다. 호별형 주택이 붙은 모집단위는 남긴다
    kept = _unit("RU-a", "안성공도 참아름 2단지", "안성시")
    removed = _unit("RU-b", "안성공도 참아름")
    empty = _unit("RU-c", "안성공도 참아름아파트 2단지")
    housed = _unit("RU-d", "안성공도 참아름 2단지 주택")
    merged = merge_split_recruit_units(
        [kept, removed, empty, housed],
        [_allocation(kept, "39형")],
        [_rent(removed, "39형")],
        keep_unit_ids={"RU-d"},
    )

    assert [u.recruit_unit_id for u in merged.recruit_units] == ["RU-a", "RU-d"]


def test_letter_suffix_only_on_rent_side_still_merges() -> None:
    # GH-839: 배정 「16」 ↔ 임대조건 「16A3」. 이름이 맞으면 앞 숫자로 같은 단지로 본다
    kept, removed = _unit("RU-a", "평택BIX"), _unit("RU-b", "평택 BIX")
    merged = merge_split_recruit_units(
        [kept, removed], [_allocation(kept, "16")], [_rent(removed, "16A3")]
    )

    assert [u.recruit_unit_id for u in merged.recruit_units] == ["RU-a"]


def test_empty_wider_units_are_deleted() -> None:
    """863: 배정·임대조건이 없고 다른 단위 이름을 품은 단위(덧이름·이어 붙임·띄어쓰기)를 지운다."""
    yangsan, yangsan_wide = _unit("RU-1", "양산대석"), _unit("RU-2", "양산대석 휴먼시아")
    a, b, c = _unit("RU-3", "장성영천2"), _unit("RU-4", "장성삼계"), _unit("RU-5", "장성수산")
    joined = _unit("RU-6", "장성영천2 장성삼계, 장성수산")
    tongyeong, spaced = _unit("RU-7", "통영안정"), _unit("RU-8", "통영 안정")
    units = [yangsan, yangsan_wide, a, b, c, joined, tongyeong, spaced]
    rents = [_rent(u, "46") for u in (yangsan, a, b, c, tongyeong)]

    merged = merge_split_recruit_units(units, [], rents)

    assert [u.name for u in merged.recruit_units] == [
        "양산대석",
        *"장성영천2 장성삼계 장성수산".split(),
        "통영안정",
    ]
    assert len(merged.rent_conditions) == 5 and len(merged.marks) == 3


def test_referenced_or_other_number_units_stay() -> None:
    """가리키는 객체가 있거나, 품은 이름 뒤가 숫자로 이어지거나(1단지 ⊄ 10단지), 짧으면 남긴다."""
    one, ten = _unit("RU-1", "대전도안 1단지"), _unit("RU-2", "대전도안 10단지")
    house, house_addr = (
        _unit("RU-3", "상도4동 미소주택"),
        _unit("RU-4", "상도4동 미소주택(성대로14길 77)"),
    )
    block, wide_block = _unit("RU-5", "A4"), _unit("RU-6", "A4블록")
    units = [one, ten, house, house_addr, block, wide_block]

    merged = merge_split_recruit_units(units, [_allocation(house_addr, "26")], [_rent(one, "46")])

    assert [u.recruit_unit_id for u in merged.recruit_units] == [
        "RU-1", "RU-2", "RU-3", "RU-4", "RU-5", "RU-6"
    ]  # fmt: skip


def test_empty_wider_house_group_unit_stays() -> None:
    """주택군 단위는 뒤에서 주택목록 행이 이름으로 붙으므로 지우지 않는다."""
    narrow = _unit("RU-1", "대방동 미소주택")
    wide = _unit("RU-2", "대방동 미소주택 2호").model_copy(update={"unit_kind": "HOUSE_GROUP"})

    merged = merge_split_recruit_units([narrow, wide], [], [_rent(narrow, "26")])

    assert len(merged.recruit_units) == 2
