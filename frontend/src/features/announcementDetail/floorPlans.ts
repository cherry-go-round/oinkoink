// 주택 상세 평면도 칸(-628). A30 평면도 중 이 모집단위 단지의 것을 고르고, 임대 조건 주택형 순서로 놓는다.

import { getNameCore } from './complexMap';
import type { FloorPlanItem, RentConditionRow } from './types';

/**
 * 모집단위의 평면도. 단지 이름이 있는 평면도는 모집단위 이름과 지명 부분이 서로 포함되는 것만 고른다.
 * 이름에 든 숫자(「진안1」·「11단지」)도 같아야 한다. 공고의 평면도에 단지 이름이 하나도 없으면(단지 하나 공고)
 * 전부다. 단지 이름이 있는 평면도가 섞였는데 하나도 맞지 않으면 빈 목록이다(다른 단지 평면도를 보여 주지 않는다).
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
    return (
      core.length >= 2 &&
      (core.includes(unitCore) || unitCore.includes(core)) &&
      hasSameNameNumbers(plan.complexName ?? '', unitName ?? '')
    );
  });
}

/**
 * 두 이름의 숫자(괄호 밖)가 같은지. 한쪽에 숫자가 없으면 같다고 본다. 지명 비교(`getNameCore`)는 숫자를 빼서
 * 「화성 진안1」과 「화성진안2 경기행복주택」, 「강동리엔파크 11단지」와 「강동리엔파크 14단지」를 가르지 못한다.
 */
function hasSameNameNumbers(a: string, b: string): boolean {
  const numbersA = getNameNumbers(a);
  const numbersB = getNameNumbers(b);
  if (numbersA.length === 0 || numbersB.length === 0) {
    return true;
  }
  return numbersA.join(',') === numbersB.join(',');
}

function getNameNumbers(name: string): string[] {
  return [...new Set(name.replace(/\([^)]*\)/g, '').match(/\d+/g) ?? [])].sort();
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
 * 이 화면 임대 조건 주택형의 평면도만 남기고 그 순서로 놓는다(-742). 「16A형」·「16A형(대학생)」은 16A 행과 맞고
 * 20A는 빠진다. 주택형이 없는 평면도(한 장에 모든 형)는 받은 순서대로 뒤에 둔다. 주택형 표기가 출처마다 달라
 * 맞는 평면도가 하나도 없으면(GH 「20평형A」 등) 거르지 않고 전부를 같은 순서로 둔다(평면도 칸이 비지 않게).
 */
export function filterFloorPlansByRows(
  floorPlans: readonly FloorPlanItem[],
  rows: readonly RentConditionRow[],
): FloorPlanItem[] {
  const rowKeys = rows.map((row) => getHouseTypeKey(row.houseType)).filter((key) => key !== '');
  const order = (plan: FloorPlanItem) => {
    const index = rowKeys.indexOf(getHouseTypeKey(plan.houseType));
    return index === -1 ? rowKeys.length : index;
  };
  const hasMatch = floorPlans.some((plan) => order(plan) < rowKeys.length);
  return floorPlans
    .filter((plan) => !hasMatch || order(plan) < rowKeys.length || !plan.houseType)
    .map((plan, index) => ({ plan, index }))
    .sort((a, b) => order(a.plan) - order(b.plan) || a.index - b.index)
    .map(({ plan }) => plan);
}

/**
 * 주택 탭 카드 대표 이미지용(-749). 이 모집단위 주택형(A15 `houseTypes`)과 맞는 평면도만 그 순서로 남긴다.
 * `filterFloorPlansByRows`와 달리 맞는 것이 없어도 전부로 돌아가지 않는다. 평면도에 단지 이름이 없는 여러 블록
 * 공고에서 모든 카드가 같은 첫 장을 쓰지 않게 하려는 것이다. 주택형 없는 평면도도 쓰지 않는다.
 */
export function filterFloorPlansByHouseTypes(
  floorPlans: readonly FloorPlanItem[],
  houseTypes: readonly string[],
): FloorPlanItem[] {
  const keys = houseTypes.map(getHouseTypeKey).filter((key) => key !== '');
  return keys.flatMap((key) =>
    floorPlans.filter((plan) => plan.houseType && getHouseTypeKey(plan.houseType) === key),
  );
}
