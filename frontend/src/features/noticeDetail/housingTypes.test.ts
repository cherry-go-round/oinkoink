import {
  findGroupConversion,
  findLikeHouseType,
  listGroupFloorPlans,
  listHouseTypeGroups,
} from './housingTypes';
import type {
  DepositConversionOption,
  FloorPlanItem,
  RentCondition,
  RentConditionRow,
} from './types';

function row(id: string, overrides: Partial<RentConditionRow> = {}): RentConditionRow {
  return {
    rentConditionId: id,
    attachKind: 'HOUSE_TYPE',
    houseType: '26A',
    house: null,
    trackId: null,
    condition: null,
    rentStructure: 'DEPOSIT_MONTHLY',
    valueStatus: 'PRESENT',
    exclusiveAreaM2: 26,
    deposit: 31_200_000,
    monthlyRent: 120_000,
    depositBreakdown: null,
    maxConversion: null,
    installmentInitial: null,
    marketRateRatio: null,
    leaseTerm: null,
    units: null,
    amountBasisDate: null,
    amountBasisNote: null,
    conversionAvailable: false,
    evidenceCount: 0,
    ...overrides,
  };
}

function condition(appliesToMe: RentCondition['appliesToMe']): RentCondition {
  return { key: 'RANK=2', appliesToMe } as RentCondition;
}

function plan(fileId: string, houseType: string | null): FloorPlanItem {
  return { fileId, houseType, complexName: null } as FloorPlanItem;
}

describe('listHouseTypeGroups', () => {
  it('모집단위 주택형 순서로 탭을 놓고, 없는 주택형은 A17 순서로 뒤에 둔다', () => {
    const rows = [
      row('a', { houseType: '44B' }),
      row('b', { houseType: '26A' }),
      row('c', { houseType: '36A' }),
    ];
    expect(listHouseTypeGroups(rows, ['26A', '36A']).map((group) => group.label)).toEqual([
      '26A',
      '36A',
      '44B',
    ]);
  });

  it('같은 주택형 행은 한 탭으로 묶고 내 조건 행을 보인다', () => {
    const rows = [
      row('other', { condition: condition('FALSE') }),
      row('mine', { condition: condition('TRUE') }),
    ];
    const [group] = listHouseTypeGroups(rows);
    expect(group.rows).toHaveLength(2);
    expect(group.row.rentConditionId).toBe('mine');
  });

  it('내 조건 판정이 없으면 판정 없는 행, 그것도 없으면 첫 행을 보인다', () => {
    expect(
      listHouseTypeGroups([row('no', { condition: condition('FALSE') }), row('unknown')])[0].row
        .rentConditionId,
    ).toBe('unknown');
    expect(
      listHouseTypeGroups([
        row('first', { condition: condition('FALSE') }),
        row('second', { condition: condition('FALSE') }),
      ])[0].row.rentConditionId,
    ).toBe('first');
  });

  it('표기가 다른 같은 주택형(괄호·「형」)은 한 탭이다', () => {
    const groups = listHouseTypeGroups([
      row('a', { houseType: '16A형' }),
      row('b', { houseType: '16A(대학생,청년)' }),
    ]);
    expect(groups).toHaveLength(1);
  });

  it('주택형이 없는 행은 행 이름으로 묶는다', () => {
    const groups = listHouseTypeGroups([row('a', { houseType: null, attachKind: 'NOTICE' })]);
    expect(groups.map((group) => group.label)).toEqual(['공통']);
  });
});

describe('findGroupConversion', () => {
  it('탭에 묶인 행 이름으로 보증금 전환을 찾는다', () => {
    const [group] = listHouseTypeGroups([row('a', { houseType: '26A' })]);
    const options = [
      { houseType: '36A', conversion: {} },
      { houseType: '26A', conversion: {} },
    ] as DepositConversionOption[];
    expect(findGroupConversion(group, options)?.houseType).toBe('26A');
    expect(findGroupConversion(group, [])).toBeNull();
  });
});

describe('listGroupFloorPlans', () => {
  const plans = [plan('26a', '26A형'), plan('36a', '36A'), plan('all', null)];

  it('탭 주택형에 맞는 평면도만 보인다', () => {
    const [group] = listHouseTypeGroups([row('a', { houseType: '26A' })]);
    expect(listGroupFloorPlans(group, plans).map((item) => item.fileId)).toEqual(['26a']);
  });

  it('맞는 평면도가 없으면 단지 평면도, 주택형 없는 탭도 단지 평면도만', () => {
    const [noMatch] = listHouseTypeGroups([row('a', { houseType: '51A' })]);
    expect(listGroupFloorPlans(noMatch, plans).map((item) => item.fileId)).toEqual(['all']);
    const [common] = listHouseTypeGroups([row('b', { houseType: null, attachKind: 'NOTICE' })]);
    expect(listGroupFloorPlans(common, plans).map((item) => item.fileId)).toEqual(['all']);
  });
});

describe('findLikeHouseType', () => {
  it('탭 키와 묶음 키가 같은 A15 주택형을 고른다', () => {
    expect(findLikeHouseType('16A', ['16A', '26A-1 (주거약자)'], 2)).toBe('16A');
    expect(findLikeHouseType('36B/36C', ['36A', '36B/36C'], 2)).toBe('36B/36C');
  });

  it('여럿이 맞으면 첫 번째를 고르지 않고 null', () => {
    expect(findLikeHouseType('16A', ['16A', '16A형'], 2)).toBeNull();
  });

  it('못 찾으면 null, 주택형 없는 탭은 탭·주택형이 하나씩일 때만 그것', () => {
    expect(findLikeHouseType('29', ['29S'], 1)).toBeNull();
    expect(findLikeHouseType('title:공통', ['59A'], 1)).toBe('59A');
    expect(findLikeHouseType('title:공통', ['59A', '74B'], 1)).toBeNull();
  });
});
