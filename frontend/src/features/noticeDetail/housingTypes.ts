// 주택 상세 「주택형별 임대 조건」(-744). A17 행을 주택형 탭으로 묶고, 탭마다 보일 행 하나와 평면도를 고른다.

import { getHouseTypeGroupKey, listPlansByHouseType } from './floorPlans';
import { getRentRowTitle } from './labels';
import type { DepositConversionOption, FloorPlanItem, RentConditionRow } from './types';

/** 주택형 탭 하나 */
export interface HouseTypeGroup {
  /** 탭 키. 단지형은 묶음 주택형 키, 그 밖(호별형·공통)은 행 이름 */
  key: string;
  /** 탭 이름. 예: '26A', '공통' */
  label: string;
  /** 금액 상자에 보일 행. 같은 주택형에 행이 여러 개면 내 조건 행 */
  row: RentConditionRow;
  /** 이 탭에 묶인 모든 행(A17 순서) */
  rows: RentConditionRow[];
}

function getGroupKey(row: RentConditionRow): string {
  const houseTypeKey = row.houseType ? getHouseTypeGroupKey(row.houseType) : '';
  return houseTypeKey !== '' ? houseTypeKey : `title:${getRentRowTitle(row)}`;
}

/** 같은 주택형 행 가운데 보일 행. 내 조건(TRUE) → 판정 없음(null) → 첫 행 */
function pickRow(rows: RentConditionRow[]): RentConditionRow {
  return (
    rows.find((row) => row.condition?.appliesToMe === 'TRUE') ??
    rows.find((row) => !row.condition || row.condition.appliesToMe === null) ??
    rows[0]
  );
}

/**
 * A17 행을 주택형 탭으로 묶는다. 탭 순서는 모집단위 주택형(A15 `houseTypes`) 순서이고, 거기 없는 주택형은
 * A17 행 순서로 뒤에 붙는다. 주택형이 없는 행(호별형·공통)은 행 이름(`getRentRowTitle`)으로 묶는다.
 */
export function listHouseTypeGroups(
  rows: readonly RentConditionRow[],
  unitHouseTypes: readonly string[] = [],
): HouseTypeGroup[] {
  const rowsByKey = new Map<string, RentConditionRow[]>();
  for (const row of rows) {
    const key = getGroupKey(row);
    rowsByKey.set(key, [...(rowsByKey.get(key) ?? []), row]);
  }
  const unitOrder = unitHouseTypes.map(getHouseTypeGroupKey);
  const rank = (key: string) => {
    const index = unitOrder.indexOf(key);
    return index === -1 ? unitOrder.length : index;
  };
  const keys = [...rowsByKey.keys()];
  return keys
    .map((key, index) => ({ key, index }))
    .sort((a, b) => rank(a.key) - rank(b.key) || a.index - b.index)
    .map(({ key }) => {
      const groupRows = rowsByKey.get(key) ?? [];
      return {
        key,
        label: getRentRowTitle(groupRows[0]),
        row: pickRow(groupRows),
        rows: groupRows,
      };
    });
}

/**
 * 탭에 맞는 찜 주택형(-751). 찜(F2)은 A15 `houseTypes` 문자열로 하므로, 탭 키와 묶음 키가 같은 A15 주택형을 고른다
 * (「16A(대학생,청년)」 탭 ↔ 「16A」). 주택형 없는 탭(공통 등)은 탭이 하나이고 A15 주택형도 하나일 때만 그것으로 본다.
 * 정확히 하나와 맞을 때만 돌려주고, 못 찾거나 여럿이 맞으면 null — 주택 상세는 그 탭에서 하트를 숨긴다
 * (잘못된 주택형을 찜하지 않게. 서버에 주택형 공통 키가 없어 문자열로 맞춘다).
 */
export function findLikeHouseType(
  groupKey: string,
  unitHouseTypes: readonly string[],
  groupCount: number,
): string | null {
  const matched = unitHouseTypes.filter(
    (houseType) => getHouseTypeGroupKey(houseType) === groupKey,
  );
  if (matched.length > 0) {
    return matched.length === 1 ? matched[0] : null;
  }
  return groupKey.startsWith('title:') && groupCount === 1 && unitHouseTypes.length === 1
    ? unitHouseTypes[0]
    : null;
}

/** 탭의 보증금 전환(A18). 전환 계산은 같은 이름의 첫 행으로 불렀으므로 행 이름으로 찾는다 */
export function findGroupConversion(
  group: HouseTypeGroup,
  options: readonly DepositConversionOption[],
): DepositConversionOption | null {
  const titles = new Set(group.rows.map(getRentRowTitle));
  return options.find((option) => titles.has(option.houseType)) ?? null;
}

/** 탭의 평면도. 주택형이 맞는 것, 없으면 주택형 없는 단지 평면도. 주택형이 없는 탭은 단지 평면도만 */
export function listGroupFloorPlans(
  group: HouseTypeGroup,
  floorPlans: readonly FloorPlanItem[],
): FloorPlanItem[] {
  if (!group.row.houseType) {
    return floorPlans.filter((plan) => !plan.houseType);
  }
  return listPlansByHouseType(floorPlans, [group.row.houseType]);
}
