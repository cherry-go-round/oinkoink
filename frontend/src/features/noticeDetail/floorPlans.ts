// 주택 상세 평면도 칸(-628). A30 평면도 중 이 모집단위 단지의 것을 고르고, 임대 조건 주택형 순서로 놓는다.

import { getNameCore } from './complexMap';
import type { FloorPlanItem, RentConditionRow } from './types';

/**
 * 모집단위의 평면도. 단지 이름이 있는 평면도는 모집단위 이름과 지명 부분이 서로 포함되는 것만 고른다.
 * 이름에 든 숫자(「진안1」·「11단지」)도 같아야 한다. 단지 이름이 있는 평면도가 섞였는데 하나도 맞지 않으면 빈 목록이다
 * (다른 단지 평면도를 보여 주지 않는다). 그다음 모집단위·임대 조건 주택형(`houseTypes`)으로 거른다(-743).
 * - 평면도에 단지 이름이 하나도 없으면 여러 단지 평면도가 섞였을 수 있어(동탄 10개 블록 공고) 주택형으로만 거른다.
 * - 주택형이 하나도 맞지 않으면 평면도를 보이지 않는다(11/12 결정). 표기가 다른 출처(GH 「20평형A」 등)도 빈 칸이다.
 */
export function listUnitFloorPlans(
  floorPlans: readonly FloorPlanItem[],
  unitName: string | null,
  houseTypes: readonly (string | null)[] = [],
  houseTypeKeys: readonly (string | null | undefined)[] = [],
): FloorPlanItem[] {
  if (floorPlans.every((plan) => !plan.complexName)) {
    return listPlansByHouseType(floorPlans, houseTypes, houseTypeKeys);
  }
  const unitCore = getNameCore(unitName ?? '');
  if (unitCore.length < 2) {
    return [];
  }
  const complexPlans = floorPlans.filter((plan) => {
    const core = getNameCore(plan.complexName ?? '');
    return (
      core.length >= 2 &&
      (core.includes(unitCore) || unitCore.includes(core)) &&
      hasSameNameNumbers(plan.complexName ?? '', unitName ?? '')
    );
  });
  return listPlansByHouseType(complexPlans, houseTypes, houseTypeKeys);
}

/**
 * 주택형으로 거른 평면도. 묶음 주택형 키(`getHouseTypeGroupKey`)가 같으면 맞다고 본다.
 * 맞는 평면도가 없으면 저장된 주택형 키(`houseTypeKeys`, -799)가 같은 평면도다(「16A」 ↔ 「16(수급자,고령자)」).
 * 그것도 없으면 주택형이 없는 평면도(한 장에 모든 형인 「단지 평면도」)만, 그것도 없으면 빈 목록이다.
 * 거를 주택형·키가 하나도 없으면(모집단위·임대 조건 둘 다 비었으면) 받은 평면도 그대로다.
 */
export function listPlansByHouseType(
  floorPlans: readonly FloorPlanItem[],
  houseTypes: readonly (string | null)[],
  houseTypeKeys: readonly (string | null | undefined)[] = [],
): FloorPlanItem[] {
  const typeKeys = new Set(houseTypes.map(getHouseTypeGroupKey).filter((key) => key !== ''));
  const savedKeys = houseTypeKeys.filter((key): key is string => !!key);
  if (typeKeys.size === 0 && savedKeys.length === 0) {
    return [...floorPlans];
  }
  const matched = floorPlans.filter(
    (plan) => plan.houseType && typeKeys.has(getHouseTypeGroupKey(plan.houseType)),
  );
  if (matched.length > 0) {
    return matched;
  }
  const keyMatched = floorPlans.filter((plan) =>
    savedKeys.some((key) => isSameHouseTypeKey(key, plan.houseTypeKey)),
  );
  return keyMatched.length > 0 ? keyMatched : floorPlans.filter((plan) => !plan.houseType);
}

/**
 * 저장된 주택형 키(-799)끼리 같은 주택형인지. 키를 `/`·`,`로 나눈 조각이 한쪽에 모두 들어 있으면 같다
 * (「25A」 ↔ 「25A,25B」). 범위 「44A-S~44R-S」는 한 조각이라 「44A」와 다르다. 어느 쪽이든 키가 없으면 false.
 * BE `HouseTypeKeyRule`과 같은 규칙이다.
 */
export function isSameHouseTypeKey(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b) {
    return false;
  }
  const piecesA = listKeyPieces(a);
  const piecesB = listKeyPieces(b);
  if (piecesA.length === 0 || piecesB.length === 0) {
    return false;
  }
  return (
    piecesA.every((piece) => piecesB.includes(piece)) ||
    piecesB.every((piece) => piecesA.includes(piece))
  );
}

function listKeyPieces(key: string): string[] {
  return key
    .split(/[/,]/)
    .map((piece) => piece.trim())
    .filter((piece) => piece !== '');
}

/**
 * 묶음 주택형 비교 키. `/`로 나눈 조각을 정렬해 잇고, 앞 숫자가 빠진 조각(`A-1`)에는 첫 조각의 숫자를 붙인다.
 * 예: '21A/A-1 (주거약자)'와 '21A/21A-1 (고령자-주거약자용)' → 둘 다 '21A/21A-1'.
 */
export function getHouseTypeGroupKey(houseType: string | null): string {
  const parts = getHouseTypeKey(houseType)
    .split('/')
    .filter((part) => part !== '');
  const prefix = parts[0]?.match(/^\d+(\.\d+)?/)?.[0] ?? '';
  return [...new Set(parts.map((part) => (/^\d/.test(part) ? part : prefix + part)))]
    .sort()
    .join('/');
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
 * 괄호가 겹쳐도('36B(고령자(주거약자),청년)') 안쪽부터 지워 모두 뺀다(-743).
 */
export function getHouseTypeKey(houseType: string | null): string {
  let text = houseType ?? '';
  let previous = '';
  while (text !== previous) {
    previous = text;
    text = text.replace(/\([^()]*\)|\[[^[\]]*\]/g, '');
  }
  return text.replace(/\s|형|㎡|타입/g, '').toUpperCase();
}

/**
 * 임대 조건 주택형 순서로 놓는다. 주택형이 맞는 평면도가 앞, 맞지 않거나 주택형이 없는 평면도는 받은 순서대로 뒤다.
 * 주택형으로 거르기(-742)는 모집단위 주택형과 함께 `listUnitFloorPlans`에서 한 번에 한다(-743).
 */
export function sortFloorPlansByRows(
  floorPlans: readonly FloorPlanItem[],
  rows: readonly RentConditionRow[],
): FloorPlanItem[] {
  const rowKeys = rows.map((row) => getHouseTypeKey(row.houseType)).filter((key) => key !== '');
  const order = (plan: FloorPlanItem) => {
    const index = rowKeys.indexOf(getHouseTypeKey(plan.houseType));
    if (index !== -1) {
      return index;
    }
    // 이름이 달라도 저장된 주택형 키가 같은 행 자리(-799)
    const keyIndex = rows.findIndex((row) =>
      isSameHouseTypeKey(row.houseTypeKey, plan.houseTypeKey),
    );
    return keyIndex === -1 ? rows.length : keyIndex;
  };
  return floorPlans
    .map((plan, index) => ({ plan, index }))
    .sort((a, b) => order(a.plan) - order(b.plan) || a.index - b.index)
    .map(({ plan }) => plan);
}

/**
 * 주택 탭 카드 대표 이미지용(-749). 이 모집단위 주택형(A15 `houseTypes`)과 맞는 평면도만 그 순서로 남긴다.
 * 주택 상세의 `listUnitFloorPlans`(-743)와 달리 주택형 없는 단지 평면도로 돌아가지 않고, 주택형을 모르면 비운다.
 * 평면도에 단지 이름이 없는 여러 블록 공고에서 모든 카드가 같은 첫 장을 쓰지 않게 하려는 것이다.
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
