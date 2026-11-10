// 주택 상세 평면도 칸(-628). A30 평면도 중 이 모집단위 단지의 것을 고르고, 임대 조건 주택형 순서로 놓는다.

import { getNameCore } from './complexMap';
import type { FloorPlanItem, RentConditionRow } from './types';

/**
 * 모집단위의 평면도. 단지 이름이 있는 평면도는 모집단위 이름과 지명 부분이 서로 포함되는 것만 고른다.
 * 공고의 평면도에 단지 이름이 하나도 없으면(단지 하나 공고) 전부다. 단지 이름이 있는 평면도가 섞였는데
 * 하나도 맞지 않으면 빈 목록이다(다른 단지 평면도를 보여 주지 않는다).
 */
export function listUnitFloorPlans(
  floorPlans: readonly FloorPlanItem[],
  unitName: string | null,
): FloorPlanItem[] {
  if (floorPlans.every((plan) => !plan.complexName)) {
    return [...floorPlans];
  }
  const unitCore = getNameCore(unitName ?? '');
  if (unitCore.length < 2) {
    return [];
  }
  return floorPlans.filter((plan) => {
    const core = getNameCore(plan.complexName ?? '');
    return core.length >= 2 && (core.includes(unitCore) || unitCore.includes(core));
  });
}

/**
 * 주택형 비교 키. 괄호 안·공백·「형」·「㎡」·「타입」을 빼고 대문자로 바꾼다. 예: '31A(청년)' → '31A', '29s' → '29S'.
 */
export function getHouseTypeKey(houseType: string | null): string {
  return (houseType ?? '')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
    .replace(/\s|형|㎡|타입/g, '')
    .toUpperCase();
}

/**
 * 임대 조건 주택형 순서로 놓는다. 주택형이 맞는 평면도가 앞, 맞지 않거나 주택형이 없는 평면도는 받은 순서대로 뒤다.
 */
export function sortFloorPlansByRows(
  floorPlans: readonly FloorPlanItem[],
  rows: readonly RentConditionRow[],
): FloorPlanItem[] {
  const rowKeys = rows.map((row) => getHouseTypeKey(row.houseType)).filter((key) => key !== '');
  const order = (plan: FloorPlanItem) => {
    const index = rowKeys.indexOf(getHouseTypeKey(plan.houseType));
    return index === -1 ? rowKeys.length : index;
  };
  return floorPlans
    .map((plan, index) => ({ plan, index }))
    .sort((a, b) => order(a.plan) - order(b.plan) || a.index - b.index)
    .map(({ plan }) => plan);
}
