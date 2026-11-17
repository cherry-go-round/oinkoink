// 주택 상세 「주택형별 임대 조건」(-744). A17 행을 주택형 탭으로 묶고, 탭마다 보일 행 하나와 평면도를 고른다.

import {
  getHouseTypeGroupKey,
  getHouseTypeKey,
  isSameHouseTypeKey,
  listPlansByHouseType,
} from './floorPlans';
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
  /** 이 탭에서 찜할 A15 주택형. 배정 기준 탭은 그 배정 주택형, 행 기준 탭은 `findLikeHouseType`. 못 맞추면 null */
  likeHouseType: string | null;
  /** 저장된 주택형 키(-799). 배정 기준 탭은 그 배정의 키, 행 기준 탭은 대표 행의 키. 없으면 null */
  houseTypeKey: string | null;
}

function getGroupKey(row: RentConditionRow): string {
  const houseTypeKey = row.houseType ? getHouseTypeGroupKey(row.houseType) : '';
  return houseTypeKey !== '' ? houseTypeKey : `title:${getRentRowTitle(row)}`;
}

/**
 * 같은 주택형 행 가운데 보일 행. 이 신청 구분 행(`trackId` 있음)을 공통 행보다 먼저 본다(-779).
 * 이 신청 구분이면서 내 조건(TRUE) → 이 신청 구분 → 내 조건(TRUE) → 판정 없음(null) → 첫 행
 */
export function pickRow(rows: readonly RentConditionRow[]): RentConditionRow {
  const trackRows = rows.filter((row) => row.trackId !== null);
  return (
    trackRows.find((row) => row.condition?.appliesToMe === 'TRUE') ??
    trackRows.find((row) => row.condition?.appliesToMe !== 'FALSE') ??
    rows.find((row) => row.condition?.appliesToMe === 'TRUE') ??
    rows.find((row) => !row.condition || row.condition.appliesToMe === null) ??
    rows[0]
  );
}

/** 주택형 이름의 앞 정수. 「059.0000A」 → 59. 숫자로 시작하지 않으면 null */
function getLeadingNumber(text: string): number | null {
  const matched = text.match(/^\d+/);
  return matched ? Number(matched[0]) : null;
}

/** 행 주택형 이름 조각들의 앞 정수. 「용인 17A1」 → [17], 「26C 36A 36C」 → [26, 36] */
function listRowHouseTypeNumbers(houseType: string): number[] {
  return houseType
    .replace(/\([^)]*\)/g, ' ')
    .split(/[\s/,·]+/)
    .map(getLeadingNumber)
    .filter((value): value is number => value !== null);
}

/**
 * 배정 주택형(A15 `houseTypes`) 하나에 맞는 임대조건 행(-779). 묶음 키가 같은 행이 있으면 그 행들이다.
 * 없으면 저장된 주택형 키(A15 `houseTypeKeys`·A17 `houseTypeKey`, -799)가 같은 행들이다(「16AS (주거약자)」 ↔ 「16AS」).
 * 배정에 키가 있으면 여기서 멈춘다. 앞 숫자만 같은 다른 주택형(「26A」 ↔ 「26A-1」) 금액을 붙이지 않기 위해서다.
 * 키가 없으면(SH·GH·매입) 행 이름 조각의 앞 숫자가 배정 주택형의 앞 숫자와 같은 행들이다. 배정은 「17」, 임대조건은
 * 「17A1」처럼 이름이 다른 공고가 있다. 주택형 없는 행(공통)은 넣지 않는다.
 */
export function listRowsForHouseType(
  houseType: string,
  rows: readonly RentConditionRow[],
  houseTypeKey: string | null = null,
): RentConditionRow[] {
  const typeKey = getHouseTypeGroupKey(houseType);
  const sameKeyRows = rows.filter(
    (row) => row.houseType !== null && getHouseTypeGroupKey(row.houseType) === typeKey,
  );
  if (sameKeyRows.length > 0) {
    return sameKeyRows;
  }
  if (houseTypeKey) {
    return rows.filter(
      (row) => row.houseType !== null && isSameHouseTypeKey(houseTypeKey, row.houseTypeKey),
    );
  }
  const typeNumber = getLeadingNumber(getHouseTypeKey(houseType));
  if (typeNumber === null) {
    return [];
  }
  return rows.filter(
    (row) => row.houseType !== null && listRowHouseTypeNumbers(row.houseType).includes(typeNumber),
  );
}

/**
 * A17 행을 주택형 탭으로 묶는다. 모집단위 주택형(A15 `houseTypes`, 찜이 받는 배정 주택형)이 있으면 그 주택형마다
 * 탭 하나다(-779). 칩·탭 수가 찜 하트가 쓰는 주택형 수와 같아지고, 다른 신청 구분에만 배정된 주택형 행은 빠진다.
 * 배정 주택형 하나라도 맞는 행이 없으면 아래 행 기준 탭으로 둔다(금액 없는 탭·사라지는 탭을 막는다).
 */
export function listHouseTypeGroups(
  rows: readonly RentConditionRow[],
  unitHouseTypes: readonly string[] = [],
  houseTypeKeys: Readonly<Record<string, string>> = {},
): HouseTypeGroup[] {
  const allocatedGroups = listAllocatedGroups(rows, unitHouseTypes, houseTypeKeys);
  return allocatedGroups ?? listRowGroups(rows, unitHouseTypes, houseTypeKeys);
}

/** 배정 주택형마다 탭 하나. 배정이 없거나, 맞는 행이 없는 배정 주택형이 있으면 null */
function listAllocatedGroups(
  rows: readonly RentConditionRow[],
  unitHouseTypes: readonly string[],
  houseTypeKeys: Readonly<Record<string, string>>,
): HouseTypeGroup[] | null {
  const houseTypes = [...new Set(unitHouseTypes)];
  if (houseTypes.length === 0) {
    return null;
  }
  const groups: HouseTypeGroup[] = [];
  for (const houseType of houseTypes) {
    const houseTypeKey = houseTypeKeys[houseType] ?? null;
    const groupRows = listRowsForHouseType(houseType, rows, houseTypeKey);
    if (groupRows.length === 0) {
      return null;
    }
    const row = pickRow(groupRows);
    groups.push({
      key: houseType,
      label: getRentRowTitle(row),
      row,
      rows: groupRows,
      likeHouseType: houseType,
      houseTypeKey: houseTypeKey ?? row.houseTypeKey ?? null,
    });
  }
  return renameDuplicateLabels(groups);
}

/**
 * 배정 기준 탭끼리 이름(행 이름)이 겹치면 그 탭들만 배정 주택형 이름으로 바꾼다(-810). 오산세교2는 배정이 「26D」·
 * 「26D (주거약자용)」인데 임대조건은 공통 행 하나라 두 탭이 모두 「26D」로 보였다. 찜은 배정 주택형 단위라 탭은 합치지 않는다.
 */
function renameDuplicateLabels(groups: HouseTypeGroup[]): HouseTypeGroup[] {
  const counts = new Map<string, number>();
  for (const group of groups) {
    counts.set(group.label, (counts.get(group.label) ?? 0) + 1);
  }
  return groups.map((group) =>
    (counts.get(group.label) ?? 0) > 1 ? { ...group, label: group.key } : group,
  );
}

/**
 * 행 기준 탭. 탭 순서는 모집단위 주택형 순서이고, 거기 없는 주택형은 A17 행 순서로 뒤에 붙는다.
 * 주택형이 없는 행(호별형·공통)은 행 이름(`getRentRowTitle`)으로 묶는다.
 */
function listRowGroups(
  rows: readonly RentConditionRow[],
  unitHouseTypes: readonly string[],
  houseTypeKeys: Readonly<Record<string, string>>,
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
      const houseTypeKey = groupRows.find((row) => row.houseTypeKey)?.houseTypeKey ?? null;
      return {
        key,
        label: getRentRowTitle(groupRows[0]),
        row: pickRow(groupRows),
        rows: groupRows,
        likeHouseType: findLikeHouseType(
          key,
          unitHouseTypes,
          keys.length,
          houseTypeKey,
          houseTypeKeys,
        ),
        houseTypeKey,
      };
    });
}

/**
 * 탭에 맞는 찜 주택형(-751). 찜(F2)은 A15 `houseTypes` 문자열로 하므로, 탭 키와 묶음 키가 같은 A15 주택형을 고른다
 * (「16A(대학생,청년)」 탭 ↔ 「16A」). 없으면 저장된 주택형 키가 같은 A15 주택형이다(-799).
 * 주택형 없는 탭(공통 등)은 탭이 하나이고 A15 주택형도 하나일 때만 그것으로 본다.
 * 정확히 하나와 맞을 때만 돌려주고, 못 찾거나 여럿이 맞으면 null — 주택 상세는 그 탭에서 하트를 숨긴다
 * (잘못된 주택형을 찜하지 않게).
 */
export function findLikeHouseType(
  groupKey: string,
  unitHouseTypes: readonly string[],
  groupCount: number,
  groupHouseTypeKey: string | null = null,
  houseTypeKeys: Readonly<Record<string, string>> = {},
): string | null {
  const matched = unitHouseTypes.filter(
    (houseType) => getHouseTypeGroupKey(houseType) === groupKey,
  );
  if (matched.length > 0) {
    return matched.length === 1 ? matched[0] : null;
  }
  const keyMatched = unitHouseTypes.filter((houseType) =>
    isSameHouseTypeKey(houseTypeKeys[houseType], groupHouseTypeKey),
  );
  if (keyMatched.length > 0) {
    return keyMatched.length === 1 ? keyMatched[0] : null;
  }
  return groupKey.startsWith('title:') && groupCount === 1 && unitHouseTypes.length === 1
    ? unitHouseTypes[0]
    : null;
}

/**
 * 탭 안에서 조건으로 고를 행(-793). 같은 주택형인데 조건(가군·나군, 소득 구간 등)마다 금액이 다른 행들이다.
 * 내 조건이 아닌 행(FALSE)은 빼고, 조건 키마다 `pickRow`로 한 행을 고른다. 조건이 하나뿐이면 빈 목록이다
 * (고를 것이 없어 칩을 두지 않는다). 순서는 A17 행 순서다.
 * 증액·감액 전환 행(`CONVERSION=…`)은 같은 주택의 전환 상태라 조건으로 나누지 않는다(-345 결정 2).
 */
export function listConditionRows(group: HouseTypeGroup): RentConditionRow[] {
  const rowsByKey = new Map<string, RentConditionRow[]>();
  for (const row of group.rows) {
    if (row.condition?.appliesToMe === 'FALSE') {
      continue;
    }
    const conditionKey = row.condition?.key ?? 'ALL';
    const key = conditionKey.startsWith('CONVERSION=') ? 'ALL' : conditionKey;
    rowsByKey.set(key, [...(rowsByKey.get(key) ?? []), row]);
  }
  if (rowsByKey.size < 2) {
    return [];
  }
  // 탭의 대표 행이 든 조건은 그 행을 칩으로 써서, 처음 화면에서 대표 행의 칩이 골라져 보이게 한다
  return [...rowsByKey.values()].map((rows) =>
    rows.includes(group.row) ? group.row : pickRow(rows),
  );
}

/**
 * 금액 상자에 보이는 행의 보증금 전환(A18). 행마다 불렀으므로 그 행 id로 찾는다(-793).
 * 못 찾으면(옛 응답·행 id 없음) 행 이름, 그다음 탭에 묶인 행 이름으로 찾는다(배정 기준 탭, -779).
 */
export function findGroupConversion(
  group: HouseTypeGroup,
  options: readonly DepositConversionOption[],
  row: RentConditionRow = group.row,
): DepositConversionOption | null {
  const shownTitle = getRentRowTitle(row);
  const titles = new Set(group.rows.map(getRentRowTitle));
  return (
    options.find((option) => option.rentConditionId === row.rentConditionId) ??
    options.find((option) => option.houseType === shownTitle) ??
    options.find((option) => titles.has(option.houseType)) ??
    null
  );
}

/**
 * 탭의 평면도. 주택형이 맞는 것, 없으면 저장된 주택형 키가 같은 것(-799), 없으면 주택형 없는 단지 평면도.
 * 주택형이 없는 탭은 단지 평면도만
 */
export function listGroupFloorPlans(
  group: HouseTypeGroup,
  floorPlans: readonly FloorPlanItem[],
): FloorPlanItem[] {
  if (!group.row.houseType) {
    return floorPlans.filter((plan) => !plan.houseType);
  }
  return listPlansByHouseType(floorPlans, [group.row.houseType], [group.houseTypeKey]);
}
