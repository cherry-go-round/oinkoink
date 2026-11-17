import {
  filterFloorPlansByHouseTypes,
  isSameHouseTypeKey,
  listPlansByHouseType,
  listUnitFloorPlans,
  sortFloorPlansByRows,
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

describe('listUnitFloorPlans 주택형 거르기(-743)', () => {
  // 11/12 실서버 화성 동탄 행복주택(블록 10곳) 평면도 일부. 단지 이름이 모두 없다.
  const dongtanPlans = [
    plan('16a', '16A형', null),
    plan('16a-youth', '16A형(대학생, 청년)', null),
    plan('16a-2021', '16A(대학생,청년)', null),
    plan('16as', '16AS형', null),
    plan('21a', '21A형', null),
    plan('21a-1', '21A/21A-1 (고령자-주거약자용)', null),
    plan('21a-2', '21A/21A-2 (청년,대학생,주거급여수급자)', null),
    plan(
      '36b',
      '36B/B-1/B-2/B-3 (청년, 신혼부부·한부모가족, 장기근속자,주거급여수급자,고령자-주거약자外)',
      null,
    ),
    plan('44a', '44A형(청년, 신혼부부.한부모가족)', null),
  ];

  it('단지 이름이 없는 공고는 모집단위 주택형이 맞는 평면도만 보인다(동탄 A4-1블록)', () => {
    expect(
      listUnitFloorPlans(dongtanPlans, 'A4-1블록', ['16A', '16A']).map((p) => p.fileId),
    ).toEqual(['16a', '16a-youth', '16a-2021']);
  });

  it('묶음 주택형은 조각이 모두 같아야 맞는다(동탄 A53블록)', () => {
    expect(
      listUnitFloorPlans(dongtanPlans, 'A53블록', ['21A/A-1 (주거약자)', '21A/A-2']).map(
        (p) => p.fileId,
      ),
    ).toEqual(['21a-1', '21a-2']);
    expect(listUnitFloorPlans(dongtanPlans, 'x', ['36B/36B-1/36B-2/36B-3'])[0].fileId).toBe('36b');
  });

  it('주택형이 맞는 평면도가 없으면 주택형 없는 단지 평면도만 보인다(여수 미평)', () => {
    const plans = [plan('complex', null, null)];

    expect(listUnitFloorPlans(plans, '여수미평1', ['26.37', '31.32']).map((p) => p.fileId)).toEqual(
      ['complex'],
    );
    expect(listUnitFloorPlans(dongtanPlans, 'A4-1블록', ['99Z'])).toEqual([]);
  });

  it('괄호가 겹친 주택형도 맞춘다(전주1산단)', () => {
    const plans = [
      plan('14a', '14A(대학생,청년,고령자,산단근로자)', null),
      plan('26a', '26A(대학생,청년,고령자,산단근로자)', null),
      plan('36a', '36A(쳥년,고령자,신혼부부 · 한부모가족,산단근로자)', null),
      plan('36b', '36B(고령자(주거약자),청년,신혼부부 ·한부모가족,산단근로자)', null),
    ];

    expect(
      listUnitFloorPlans(plans, '전주1산단(전주팔복)', ['14A', '26A', '26B', '36A', '36B']).map(
        (p) => p.fileId,
      ),
    ).toEqual(['14a', '26a', '36a', '36b']);
  });

  it('거를 주택형이 없으면 평면도를 그대로 보인다', () => {
    expect(listUnitFloorPlans(dongtanPlans, 'A4-1블록', [null, ''])).toHaveLength(
      dongtanPlans.length,
    );
  });

  it('단지 이름으로 고른 평면도도 주택형으로 거르고, 하나도 맞지 않으면 보이지 않는다', () => {
    const plans = [
      plan('a', '22A', '화성진안1 경기행복주택'),
      plan('b', '26A', '화성진안1 경기행복주택'),
      plan('c', '22A', '화성진안2 경기행복주택'),
    ];

    expect(listUnitFloorPlans(plans, '화성 진안1', ['26A']).map((p) => p.fileId)).toEqual(['b']);
    expect(listUnitFloorPlans(plans, '화성 진안1', ['99Z'])).toEqual([]);
  });

  it('임대 조건에 없는 주택형 평면도는 뺀다(-742, 16A 화면에 20A·20B 없음)', () => {
    const plans = [
      plan('16a', '16A형', null),
      plan('16a-univ', '16A형(대학생)', null),
      plan('20a', '20A', null),
      plan('20b', '20B(주거급여수급자)', null),
    ];

    expect(listUnitFloorPlans(plans, 'x', ['16A']).map((p) => p.fileId)).toEqual([
      '16a',
      '16a-univ',
    ]);
  });

  it('주택형 표기가 달라 하나도 맞지 않으면 보이지 않는다(11/12 결정, GH 「20평형A」)', () => {
    const plans = [plan('a', '20평형A', null), plan('b', '20평형B', null)];

    expect(listUnitFloorPlans(plans, 'x', ['20A'])).toEqual([]);
  });
});

describe('sortFloorPlansByRows 주택형 비교', () => {
  // 괄호 안·공백·「형」·「㎡」·「타입」을 빼고 대문자로 맞춘다.
  it.each([
    ['31A(청년)', '31A'],
    ['29s', '29S'],
    ['39형', '39'],
    ['17 타입', '17'],
    ['16A[대학]', '16A'],
    ['36B(고령자(주거약자),청년)', '36B'],
    ['26A-1형[고령자(주거약자용)]', '26A-1'],
  ])('평면도 %s는 임대 조건 %s와 맞는다', (houseType, rowHouseType) => {
    const plans = [plan('other', '99', null), plan('match', houseType, null)];

    expect(sortFloorPlansByRows(plans, [row(rowHouseType)])[0].fileId).toBe('match');
  });

  it('주택형이 없는 평면도와 임대 조건은 맞추지 않는다', () => {
    const plans = [plan('none', null, null), plan('b', '44A', null)];

    expect(sortFloorPlansByRows(plans, [row(null), row('44A')]).map((p) => p.fileId)).toEqual([
      'b',
      'none',
    ]);
  });
});

describe('sortFloorPlansByRows', () => {
  it('임대 조건 주택형 순서로 놓고 주택형 없는 평면도는 받은 순서대로 뒤에 둔다', () => {
    const plans = [plan('x', null, null), plan('b', '44A', null), plan('a', '31A(청년)', null)];

    const sorted = sortFloorPlansByRows(plans, [row('31A'), row('44A')]);

    expect(sorted.map((p) => p.fileId)).toEqual(['a', 'b', 'x']);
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

describe('저장된 주택형 키(-799)', () => {
  it.each([
    ['16AS', '16AS', true],
    ['25A', '25A,25B', true],
    ['21A/21A-1', '21A', true],
    ['44A', '44A-S~44R-S', false],
    ['41A/41B', '41C', false],
    ['26A', null, false],
    [undefined, undefined, false],
  ])('%s ↔ %s → %s', (a, b, expected) => {
    expect(isSameHouseTypeKey(a, b)).toBe(expected);
    expect(isSameHouseTypeKey(b, a)).toBe(expected);
  });

  it('이름으로 못 맞추면 키가 같은 평면도, 그것도 없으면 단지 평면도다', () => {
    const plans = [
      { ...plan('p24a', '24A형', null), houseTypeKey: '24A' },
      plan('all', null, null),
    ];
    expect(listPlansByHouseType(plans, ['24'], ['24A']).map((found) => found.fileId)).toEqual([
      'p24a',
    ]);
    expect(listPlansByHouseType(plans, ['24'], [null]).map((found) => found.fileId)).toEqual([
      'all',
    ]);
  });

  it('행 순서로 놓을 때 이름이 달라도 키가 같은 행 자리에 둔다', () => {
    const plans = [
      { ...plan('p36', '36형', null), houseTypeKey: '36' },
      { ...plan('p16', '16(수급자)', null), houseTypeKey: '16' },
    ];
    const rows = [
      { houseType: '16A', houseTypeKey: '16' },
      { houseType: '36A', houseTypeKey: '36' },
    ] as RentConditionRow[];
    expect(sortFloorPlansByRows(plans, rows).map((found) => found.fileId)).toEqual(['p16', 'p36']);
  });
});
