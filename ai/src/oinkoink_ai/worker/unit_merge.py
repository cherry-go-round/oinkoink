"""같은 단지가 모집단위 둘 이상으로 갈라진 추출 결과를 하나로 합치기(782).

LLM이 같은 단지를 이름만 다른 모집단위 여럿으로 낼 때가 있다. 두 모양을 합친다.

- 엇갈린 모양: 공급 배정은 한 모집단위(시·군·구가 채워진 쪽)에, 임대조건은 이름이 같거나
  비슷한 다른 모집단위(시·군·구가 빈 쪽)에 붙었다(완주삼례 「완주삼례A-1」 ↔ 「완주삼례 A-1BL」).
  주택 탭에서 배정 쪽 카드에 금액이 없고 임대조건 쪽은 「신청할 수 없는 주택」으로 따로 보인다.
- 동탄 모양(772): 공급 배정이 똑같은 두 모집단위 중 한쪽은 지명 없는 블록 코드(「A4-1블록」),
  다른 쪽은 지명이 있다(「화성동탄2 A4-1블록」). 임대조건이 주택형별로 양쪽에 나뉜다.
- 빈 덧이름(863): 배정·임대조건이 없는 모집단위가 다른 단위 이름을 품는다(「양산대석 휴먼시아」,
  이어 붙인 「장성영천2 장성삼계, 장성수산」, 띄어쓰기만 다른 「통영 안정」). 지운다.

남기는 쪽은 배정이 있는 모집단위다(찜은 배정 주택형·모집단위 이름표로 저장한다). 빼는 쪽
임대조건은 남기는 쪽으로 옮기고 natural_key 앞부분을 남기는 쪽 키로 바꾼다. 짝은 784 단지 이름
맞추기 규칙(`find_complex_index`)으로 하나만 고르고, 둘 이상이면 어느 쪽인지 몰라 합치지 않는다.
LLM은 부르지 않는다.
"""

from __future__ import annotations

import re
from collections.abc import Collection, Iterable, Sequence
from dataclasses import dataclass, field

from oinkoink_ai.schema.codes import RecruitUnitKind
from oinkoink_ai.schema.models import RecruitUnit, RentCondition, SupplyAllocation
from oinkoink_ai.store.complex_links import (
    UnitMatchMethod,
    build_house_type_key,
    find_complex_index,
)
from oinkoink_ai.validate.checks import contains_unit_name

# 지명 부분을 볼 때 빼는 낱말. FE `complexMap.ts`의 `getNameCore`와 같은 규칙이다(772)
_NAME_NOISE_WORDS = (
    "공공임대",
    "국민임대",
    "영구임대",
    "행복주택",
    "아파트",
    "역세권",
    "블록",
    "단지",
)
_BLOCK_CODE = re.compile(r"([A-Za-z]+|[가-힣]{1,3})?-?(\d+(?:-\d+)?)\s*블록")
# 이름만으로 짝을 고를 때(주택형으로 확인할 수 없을 때) 믿는 규칙. 지명·블록만 맞은 것은 쓰지 않는다
_NAME_ONLY_METHODS = frozenset({UnitMatchMethod.FULL_NAME})


@dataclass
class UnitMergeResult:
    recruit_units: list[RecruitUnit]
    supply_allocations: list[SupplyAllocation]
    rent_conditions: list[RentCondition]
    # 합친 내용(사람이 읽는 줄). 파이프라인 marks와 일회성 도구 보고에 쓴다
    marks: list[str] = field(default_factory=list)


def merge_split_recruit_units(
    recruit_units: Sequence[RecruitUnit],
    supply_allocations: Sequence[SupplyAllocation],
    rent_conditions: Sequence[RentCondition],
    *,
    keep_unit_ids: Collection[str] = (),
) -> UnitMergeResult:
    """갈라진 모집단위를 합친 목록을 돌려준다. 합칠 것이 없으면 받은 그대로다.

    `keep_unit_ids`는 지우면 안 되는 모집단위(호별형 주택이 붙은 것 등)다.
    """
    result = UnitMergeResult(list(recruit_units), list(supply_allocations), list(rent_conditions))
    _merge_same_allocation_pairs(result, keep_unit_ids)
    _merge_crossed_pairs(result, keep_unit_ids)
    _delete_empty_wider_units(result, keep_unit_ids)
    return result


# ---- 엇갈린 모양


def _merge_crossed_pairs(result: UnitMergeResult, keep_unit_ids: Collection[str]) -> None:
    allocated = {a.recruit_unit_id for a in result.supply_allocations if a.recruit_unit_id}
    rented = {r.recruit_unit_id for r in result.rent_conditions if r.recruit_unit_id}
    alloc_only = [u for u in result.recruit_units if u.recruit_unit_id in allocated - rented]
    rent_only = [
        u
        for u in result.recruit_units
        if u.recruit_unit_id in rented - allocated and u.recruit_unit_id not in keep_unit_ids
    ]
    named: dict[str, list[RecruitUnit]] = {}
    passed: set[tuple[str, str]] = set()
    for unit in alloc_only:
        candidates = [c for c in rent_only if _is_same_kind(unit, c)]
        found = _find_partner(unit, candidates, result)
        if found is not None:
            partner, ok = found
            named.setdefault(partner.recruit_unit_id, []).append(unit)
            if ok:
                passed.add((partner.recruit_unit_id, unit.recruit_unit_id))
    # 이름으로 배정 쪽 둘 이상이 같은 임대조건 모집단위를 고르면 두 단지를 한 이름에 쓴 것이다
    # (GH-839 「안양 관양 화성 진안2」). 주택형과 관계없이 어느 쪽 행인지 몰라 합치지 않는다
    kept_by_removed = {
        removed: units[0]
        for removed, units in named.items()
        if len(units) == 1 and (removed, units[0].recruit_unit_id) in passed
    }
    if not kept_by_removed:
        return
    moved = _move_rent_conditions(result, kept_by_removed)
    # 짝을 정한 뒤에도 임대조건만 남은 모집단위가 남긴 쪽과 이름이 맞고 주택형이 겹치면 같은 단지의
    # 다른 표를 따로 읽은 것이다(61206 평택안성: 한쪽은 임대보증금·월임대료, 다른 쪽은 전환 보증금).
    # 행이 모두 같으면 같은 행이 두 번 실린 것이라 지우고, 다르면 남긴 쪽으로 함께 옮긴다
    kept_units = list({u.recruit_unit_id: u for u in kept_by_removed.values()}.values())
    extra: dict[str, RecruitUnit] = {}
    for unit in rent_only:
        if unit.recruit_unit_id in kept_by_removed:
            continue
        kept = _find_named_unit(unit, kept_units)
        if kept is None or not _has_common_house_type(result, kept, unit):
            continue
        if _list_row_keys(result, unit.recruit_unit_id) <= moved.get(kept.recruit_unit_id, set()):
            _delete_unit_with_rents(result, unit)
            result.marks.append(
                f"모집단위 합침: 겹친 임대조건 지움 {unit.name!r} (같은 행이 {kept.name!r}에)"
            )
        else:
            extra[unit.recruit_unit_id] = kept
    if extra:
        _move_rent_conditions(result, extra)
    _delete_empty_named_units(result, kept_units, keep_unit_ids)


def _has_common_house_type(result: UnitMergeResult, kept: RecruitUnit, unit: RecruitUnit) -> bool:
    """남긴 쪽(배정)과 그 모집단위(임대조건)의 주택형이 하나 이상 겹친다(`_overlaps`)."""
    alloc_keys = _list_house_type_keys(
        a.house_type for a in result.supply_allocations if a.recruit_unit_id == kept.recruit_unit_id
    )
    rent_keys = _list_house_type_keys(
        r.house_type for r in result.rent_conditions if r.recruit_unit_id == unit.recruit_unit_id
    )
    return _overlaps(alloc_keys, rent_keys)


def _overlaps(alloc_keys: set[str], rent_keys: set[str]) -> bool:
    """키가 같거나, 키가 안 맞아도 앞 숫자(전용면적 정수)가 같은 주택형이 있다.

    배정은 「16」, 임대조건은 「16A3」처럼 한쪽에만 글자가 붙는 공고가 있다(GH-839).
    이름은 이미 맞은 짝이라 앞 숫자로 같은 단지인지 본다.
    """
    if alloc_keys & rent_keys:
        return True
    return bool(_list_key_numbers(alloc_keys) & _list_key_numbers(rent_keys))


def _list_key_numbers(keys: set[str]) -> set[int]:
    return {int(m.group(0)) for key in keys if (m := re.match(r"\d+", key))}


def _find_partner(
    unit: RecruitUnit, candidates: Sequence[RecruitUnit], result: UnitMergeResult
) -> tuple[RecruitUnit, bool] | None:
    """배정만 있는 모집단위의 임대조건 쪽 짝(이름 규칙으로 하나)과 주택형까지 맞는지.

    이름으로 고른 짝이 없으면 None이다. 주택형이 안 맞아도 짝은 돌려준다(두 단지 이름 확인용).
    """
    if not candidates:
        return None
    found = find_complex_index([c.name for c in candidates], unit.name)
    if found is None or found[1] == UnitMatchMethod.ONLY_COMPLEX:
        return None
    partner = candidates[found[0]]
    alloc_keys = _list_house_type_keys(
        a.house_type for a in result.supply_allocations if a.recruit_unit_id == unit.recruit_unit_id
    )
    rent_keys = _list_house_type_keys(
        r.house_type for r in result.rent_conditions if r.recruit_unit_id == partner.recruit_unit_id
    )
    if alloc_keys and rent_keys:
        return partner, _overlaps(alloc_keys, rent_keys)
    return partner, found[1] in _NAME_ONLY_METHODS


def _list_house_type_keys(house_types: Iterable[str | None]) -> set[str]:
    """주택형 키 조각. 「26A·26B」 → {26A, 26B}. 숫자로 시작하지 않는 주택형은 뺀다."""
    keys: set[str] = set()
    for house_type in house_types:
        key = build_house_type_key(house_type) if house_type else None
        if key:
            keys.update(key.split("/"))
    return keys


def _is_same_kind(a: RecruitUnit, b: RecruitUnit) -> bool:
    return a.unit_kind == b.unit_kind and a.recruit_group_id == b.recruit_group_id


def _find_named_unit(unit: RecruitUnit, kept_units: Sequence[RecruitUnit]) -> RecruitUnit | None:
    found = find_complex_index([k.name for k in kept_units], unit.name)
    if found is None or found[1] == UnitMatchMethod.ONLY_COMPLEX:
        return None
    kept = kept_units[found[0]]
    return kept if _is_same_kind(unit, kept) else None


def _list_row_keys(result: UnitMergeResult, unit_id: str) -> set[tuple[object, ...]]:
    return {_row_key(r) for r in result.rent_conditions if r.recruit_unit_id == unit_id}


def _row_key(rent: RentCondition) -> tuple[object, ...]:
    return (
        rent.house_type,
        rent.applies_if_key,
        rent.value_status,
        rent.deposit,
        rent.monthly_rent,
        rent.max_conversion_deposit,
        rent.min_conversion_deposit,
    )


def _move_rent_conditions(
    result: UnitMergeResult, kept_by_removed: dict[str, RecruitUnit]
) -> dict[str, set[tuple[object, ...]]]:
    """빼는 쪽 임대조건을 남기는 쪽으로 옮기고 빼는 모집단위를 지운다.

    남긴 쪽 모집단위별로 옮긴 행 키를 낸다.
    """
    removed_units = {
        u.recruit_unit_id: u for u in result.recruit_units if u.recruit_unit_id in kept_by_removed
    }
    moved: dict[str, set[tuple[object, ...]]] = {}
    rents = []
    for rent in result.rent_conditions:
        kept = kept_by_removed.get(rent.recruit_unit_id or "")
        if kept is None:
            rents.append(rent)
            continue
        removed = removed_units[rent.recruit_unit_id or ""]
        rents.append(
            rent.model_copy(
                update={
                    "recruit_unit_id": kept.recruit_unit_id,
                    "natural_key": _replace_key_prefix(
                        rent.natural_key, removed.natural_key, kept.natural_key
                    ),
                }
            )
        )
        moved.setdefault(kept.recruit_unit_id, set()).add(_row_key(rent))
    result.rent_conditions = rents
    result.recruit_units = [
        u for u in result.recruit_units if u.recruit_unit_id not in kept_by_removed
    ]
    for removed_id, kept in kept_by_removed.items():
        result.marks.append(
            f"모집단위 합침: {removed_units[removed_id].name!r}의 임대조건을 {kept.name!r}로 옮김"
        )
    return moved


def _delete_unit_with_rents(result: UnitMergeResult, unit: RecruitUnit) -> None:
    result.recruit_units = [
        u for u in result.recruit_units if u.recruit_unit_id != unit.recruit_unit_id
    ]
    result.rent_conditions = [
        r for r in result.rent_conditions if r.recruit_unit_id != unit.recruit_unit_id
    ]


def _delete_empty_named_units(
    result: UnitMergeResult, kept_units: Sequence[RecruitUnit], keep_unit_ids: Collection[str]
) -> None:
    """배정·임대조건이 모두 없고 남긴 쪽과 이름이 맞는 모집단위를 지운다(같은 단지가 또 보인다)."""
    used = {a.recruit_unit_id for a in result.supply_allocations} | {
        r.recruit_unit_id for r in result.rent_conditions
    }
    for unit in list(result.recruit_units):
        if unit.recruit_unit_id in used or unit.recruit_unit_id in keep_unit_ids:
            continue
        kept = _find_named_unit(unit, kept_units)
        if kept is not None and kept.recruit_unit_id != unit.recruit_unit_id:
            result.recruit_units = [
                u for u in result.recruit_units if u.recruit_unit_id != unit.recruit_unit_id
            ]
            result.marks.append(
                f"모집단위 합침: 빈 모집단위 {unit.name!r} 지움(같은 단지 {kept.name!r})"
            )


def _replace_key_prefix(key: str, removed_key: str, kept_key: str) -> str:
    return kept_key + key[len(removed_key) :] if key.startswith(f"{removed_key}|") else key


# ---- 빈 덧이름(863)


def _delete_empty_wider_units(result: UnitMergeResult, keep_unit_ids: Collection[str]) -> None:
    """배정·임대조건이 없고 이름이 다른 모집단위 이름을 품은 모집단위를 지운다(863).

    「양산대석 휴먼시아」 ⊃ 「양산대석」, 셋을 이어 붙인 「장성영천2 장성삼계, 장성수산」 ⊃
    「장성영천2」, 띄어쓰기만 다른 「통영 안정」 = 「통영안정」. 아무것도 가리키지 않으니 옮길
    것이 없다. 단지 단위만 본다. 품는지는 `contains_unit_name`(데이터 묶음 이름 검사와 같다)이 본다.
    """
    used = {a.recruit_unit_id for a in result.supply_allocations} | {
        r.recruit_unit_id for r in result.rent_conditions
    }
    for unit in list(result.recruit_units):
        if unit.recruit_unit_id in used or unit.recruit_unit_id in keep_unit_ids:
            continue
        if unit.unit_kind != RecruitUnitKind.COMPLEX:
            continue  # 주택군·지역 단위는 뒤에서 주택목록 행이 이름으로 찾아 붙는다(build_houses)
        name = _compact(unit.name)
        others = [u for u in result.recruit_units if u.recruit_unit_id != unit.recruit_unit_id]
        inner = next((u for u in others if contains_unit_name(name, _compact(u.name))), None)
        if inner is None:
            continue
        result.recruit_units = [
            u for u in result.recruit_units if u.recruit_unit_id != unit.recruit_unit_id
        ]
        result.marks.append(
            f"모집단위 합침: 빈 모집단위 {unit.name!r} 지움(다른 단위 이름 {inner.name!r}을 품음)"
        )


def _compact(name: str) -> str:
    return re.sub(r"\s+", "", name)


# ---- 동탄 모양(772)


def _merge_same_allocation_pairs(result: UnitMergeResult, keep_unit_ids: Collection[str]) -> None:
    """블록 번호가 같은 지명 없는 모집단위·지명 있는 모집단위 쌍 중 배정이 똑같은 것을 합친다.

    남길 쪽은 지명 없는 쪽(시·도·시군구가 채워져 있다)이다. 빼는 쪽 배정은 지우고 임대조건은 옮긴다.
    """
    code_only: dict[str, list[RecruitUnit]] = {}
    with_place: dict[str, list[RecruitUnit]] = {}
    for unit in result.recruit_units:
        block = _find_block_code(unit.name)
        if block is None:
            continue
        target = with_place if _get_name_core(unit.name) else code_only
        target.setdefault(block, []).append(unit)
    kept_by_removed: dict[str, RecruitUnit] = {}
    for block, kept_units in code_only.items():
        removed_units = with_place.get(block, [])
        if len(kept_units) != 1 or len(removed_units) != 1:
            continue
        kept, removed = kept_units[0], removed_units[0]
        if removed.recruit_unit_id in keep_unit_ids:
            continue
        kept_keys = _list_allocation_keys(result, kept.recruit_unit_id)
        if kept_keys and kept_keys == _list_allocation_keys(result, removed.recruit_unit_id):
            kept_by_removed[removed.recruit_unit_id] = kept
    if not kept_by_removed:
        return
    result.supply_allocations = [
        a for a in result.supply_allocations if a.recruit_unit_id not in kept_by_removed
    ]
    _move_rent_conditions(result, kept_by_removed)


def _get_name_core(name: str) -> str:
    core = re.sub(r"[^가-힣]", "", re.sub(r"\([^)]*\)", "", name))
    for word in _NAME_NOISE_WORDS:
        core = core.replace(word, "")
    return core


def _find_block_code(name: str) -> str | None:
    match = _BLOCK_CODE.search(name)
    return f"{match.group(1) or ''}{match.group(2)}".upper() if match else None


def _list_allocation_keys(result: UnitMergeResult, unit_id: str) -> list[tuple[object, ...]]:
    return sorted(
        (a.apply_track_id, a.house_type, a.units, a.allocation_group_id or "")
        for a in result.supply_allocations
        if a.recruit_unit_id == unit_id
    )
