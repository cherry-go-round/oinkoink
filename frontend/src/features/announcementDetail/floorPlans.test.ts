import {
  filterFloorPlansByHouseTypes,
  filterFloorPlansByRows,
  listUnitFloorPlans,
} from './floorPlans';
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

  it('이름의 숫자가 다른 단지 평면도는 고르지 않는다', () => {
    const plans = [
      plan('a', '22A', '화성진안1 경기행복주택'),
      plan('b', '22A', '화성진안2 경기행복주택'),
      plan('c', '16A', '동탄호수공원(A76-1) 경기행복주택'),
      plan('d', '17', '강동리엔파크 11단지'),
      plan('e', '17', '강동리엔파크 14단지'),
    ];

    expect(listUnitFloorPlans(plans, '화성 진안1').map((p) => p.fileId)).toEqual(['a']);
    expect(listUnitFloorPlans(plans, '동탄 호수공원').map((p) => p.fileId)).toEqual(['c']);
    expect(listUnitFloorPlans(plans, '강동리엔파크 14단지').map((p) => p.fileId)).toEqual(['e']);
  });
});

describe('filterFloorPlansByRows 주택형 비교', () => {
  // 괄호 안·공백·「형」·「㎡」·「타입」을 빼고 대문자로 맞춘다.
  it.each([
    ['31A(청년)', '31A'],
    ['29s', '29S'],
    ['39형', '39'],
    ['17 타입', '17'],
    ['16A[대학]', '16A'],
  ])('평면도 %s는 임대 조건 %s와 맞는다', (houseType, rowHouseType) => {
    const plans = [plan('other', '99', null), plan('match', houseType, null)];

    expect(filterFloorPlansByRows(plans, [row(rowHouseType)])[0].fileId).toBe('match');
  });

  it('주택형이 없는 평면도와 임대 조건은 맞추지 않는다', () => {
    const plans = [plan('none', null, null), plan('b', '44A', null)];

    expect(filterFloorPlansByRows(plans, [row(null), row('44A')]).map((p) => p.fileId)).toEqual([
      'b',
      'none',
    ]);
  });
});

describe('filterFloorPlansByRows', () => {
  it('임대 조건 주택형 순서로 놓고 주택형 없는 평면도는 받은 순서대로 뒤에 둔다', () => {
    const plans = [plan('x', null, null), plan('b', '44A', null), plan('a', '31A(청년)', null)];

    const sorted = filterFloorPlansByRows(plans, [row('31A'), row('44A')]);

    expect(sorted.map((p) => p.fileId)).toEqual(['a', 'b', 'x']);
  });

  it('임대 조건에 없는 주택형 평면도는 뺀다(16A 화면에 20A·20B 없음)', () => {
    const plans = [
      plan('16a', '16A형', null),
      plan('16a-univ', '16A형(대학생)', null),
      plan('20a', '20A', null),
      plan('20b', '20B(주거급여수급자)', null),
    ];

    const filtered = filterFloorPlansByRows(plans, [row('16A')]);

    expect(filtered.map((p) => p.fileId)).toEqual(['16a', '16a-univ']);
  });

  it('맞는 평면도가 하나도 없으면 거르지 않고 전부 둔다', () => {
    const plans = [plan('a', '20평형A', null), plan('b', '20평형B', null)];

    expect(filterFloorPlansByRows(plans, [row('20A')]).map((p) => p.fileId)).toEqual(['a', 'b']);
  });
});

describe('filterFloorPlansByHouseTypes', () => {
  const plans = [
    plan('16a', '16A형', null),
    plan('26a', '26A', null),
    plan('all', null, null),
    plan('16a-univ', '16A형(대학생)', null),
  ];

  it('모집단위 주택형 순서로 맞는 평면도만 남긴다', () => {
    expect(filterFloorPlansByHouseTypes(plans, ['26A', '16A']).map((p) => p.fileId)).toEqual([
      '26a',
      '16a',
      '16a-univ',
    ]);
  });

  it('맞는 것이 없거나 주택형을 모르면 비운다(전부로 돌아가지 않는다)', () => {
    expect(filterFloorPlansByHouseTypes(plans, ['36A'])).toEqual([]);
    expect(filterFloorPlansByHouseTypes(plans, [])).toEqual([]);
  });
});
