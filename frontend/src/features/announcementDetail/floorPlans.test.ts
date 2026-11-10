import { getHouseTypeKey, listUnitFloorPlans, sortFloorPlansByRows } from './floorPlans';
import type { FloorPlanItem, RentConditionRow } from './types';

function plan(fileId: string, houseType: string | null, complexName: string | null): FloorPlanItem {
  return {
    fileId,
    houseType,
    complexName,
    fileName: `${fileId}.jpg`,
    sourceName: 'LH청약플러스',
    sourceUrl: `https://apply.lh.or.kr/${fileId}.jpg`,
    imageUrl: null,
    expiresAt: null,
  };
}

function row(houseType: string | null): RentConditionRow {
  return { houseType } as RentConditionRow;
}

describe('listUnitFloorPlans', () => {
  it('단지 이름이 없는 공고는 평면도를 모두 보인다', () => {
    const plans = [plan('a', '31A(청년)', null), plan('b', '44A', null)];

    expect(listUnitFloorPlans(plans, '정선사북 행복주택').map((p) => p.fileId)).toEqual(['a', 'b']);
  });

  it('단지 이름이 있으면 모집단위와 지명이 맞는 평면도만 고른다', () => {
    const plans = [
      plan('a', '17', '강동리엔파크 14단지'),
      plan('b', '36', '꿈의숲 롯데캐슬 (미아4)_서울리츠2호'),
    ];

    expect(listUnitFloorPlans(plans, '강동리엔파크 14단지').map((p) => p.fileId)).toEqual(['a']);
    expect(listUnitFloorPlans(plans, '천왕연지마을 1')).toEqual([]);
    expect(listUnitFloorPlans(plans, null)).toEqual([]);
  });
});

describe('getHouseTypeKey', () => {
  it.each([
    ['31A(청년)', '31A'],
    ['29s', '29S'],
    ['39형', '39'],
    ['17 타입', '17'],
    ['16A[대학]', '16A'],
    [null, ''],
  ])('%s → %s', (houseType, key) => {
    expect(getHouseTypeKey(houseType)).toBe(key);
  });
});

describe('sortFloorPlansByRows', () => {
  it('임대 조건 주택형 순서로 놓고 맞지 않는 평면도는 받은 순서대로 뒤에 둔다', () => {
    const plans = [plan('x', null, null), plan('b', '44A', null), plan('a', '31A(청년)', null)];

    const sorted = sortFloorPlansByRows(plans, [row('31A'), row('44A')]);

    expect(sorted.map((p) => p.fileId)).toEqual(['a', 'b', 'x']);
  });
});
