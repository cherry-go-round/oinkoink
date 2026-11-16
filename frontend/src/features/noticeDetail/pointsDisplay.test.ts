import { createPointsRows } from './pointsDisplay';
import type { PointsItem } from './types';

function createItem(overrides: Partial<PointsItem> & Pick<PointsItem, 'itemCode'>): PointsItem {
  return {
    itemId: overrides.itemCode,
    title: '배점기준 ①',
    state: 'NOT_MET',
    points: null,
    maxPoints: 3,
    reasonCode: null,
    missingFields: [],
    proofDocumentNames: [],
    linkAction: { type: 'VIEW_EVIDENCE', questionIds: [] },
    evidenceCount: 1,
    ...overrides,
  };
}

/** 항목 하나로 만든 줄의 이름 */
function getRowName(item: PointsItem): string {
  return createPointsRows([item])[0].name;
}

/** 배점 표 한 줄을 '구간 점수' 한 줄로 합친 것 */
function getTierTexts(item: PointsItem): string[] {
  return createPointsRows([item])[0].tiers.map((tier) => `${tier.label} ${tier.pointsText}`);
}

describe('항목 줄 이름', () => {
  it('코드로 화면 이름을 붙인다', () => {
    expect(getRowName(createItem({ itemCode: 'POINTS_RESIDENCE' }))).toBe('거주 기간');
  });

  it('모르는 코드는 원문에서 번호를 뗀다', () => {
    const item = createItem({ itemCode: 'OTHER_MERIT', title: '우선공급 배점 ③ 장애인 등' });

    expect(getRowName(item)).toBe('장애인 등');
  });

  it('번호뿐인 원문은 첫 구간 이름을 쓴다', () => {
    const item = createItem({
      itemCode: 'POINTS_UNKNOWN',
      title: '배점기준 ⑤',
      tiers: [{ label: '부모·자녀간 육아 지원세대', points: 3 }],
    });

    expect(getRowName(item)).toBe('부모·자녀간 육아 지원세대');
  });

  it('구간도 없으면 원문을 그대로 쓴다', () => {
    const item = createItem({ itemCode: 'POINTS_UNKNOWN', title: '배점기준 ⑤' });

    expect(getRowName(item)).toBe('배점기준 ⑤');
  });
});

describe('배점 구간', () => {
  it('공주 거주·청약 구간에서 공통 앞말을 뗀다', () => {
    const residence = createItem({
      itemCode: 'POINTS_RESIDENCE',
      tiers: [
        { label: '공주시 계속거주 1년 이상 3년 미만', points: 1 },
        { label: '공주시 계속거주 3년 이상 5년 미만', points: 2 },
        { label: '공주시 계속거주 5년 이상', points: 3 },
      ],
    });
    const subscription = createItem({
      itemCode: 'POINTS_SUBSCRIPTION',
      tiers: [
        { label: '청약저축 납입 6~12회', points: 1 },
        { label: '청약저축 납입 61회 이상', points: 6 },
      ],
    });

    expect(getTierTexts(residence)).toEqual([
      '1년 이상 3년 미만 1점',
      '3년 이상 5년 미만 2점',
      '5년 이상 3점',
    ]);
    expect(getTierTexts(subscription)).toEqual(['6~12회 1점', '61회 이상 6점']);
  });

  it('제주·SH 구간의 끝 표시를 뗀다', () => {
    const jeju = createItem({
      itemCode: 'POINTS_SUBSCRIPTION',
      tiers: [
        { label: '청약저축·주택청약종합저축 납입 24회 이상 가점', points: 3 },
        { label: '청약저축·주택청약종합저축 납입 6회 이상 12회 미만 가점', points: 1 },
      ],
    });
    const sh = createItem({
      itemCode: 'POINTS_SUBSCRIPTION',
      tiers: [
        { label: '청약저축 납입 24회 이상 3점', points: 3 },
        { label: '청약저축 납입 6~23회 1점', points: 1 },
      ],
    });

    expect(getTierTexts(jeju)).toEqual(['24회 이상 3점', '6회 이상 12회 미만 1점']);
    expect(getTierTexts(sh)).toEqual(['24회 이상 3점', '6~23회 1점']);
  });

  it('공통이어도 기준 숫자는 남긴다', () => {
    const item = createItem({
      itemCode: 'POINTS_RESIDENCE',
      tiers: [
        { label: '거주지 및 거주기간 3년 이상', points: 3 },
        { label: '거주지 및 거주기간 3년 미만 1점', points: 1 },
      ],
    });

    expect(getTierTexts(item)).toEqual(['3년 이상 3점', '3년 미만 1점']);
  });

  it('떼면 말이 끊기는 구간은 원문을 둔다', () => {
    const item = createItem({
      itemCode: 'POINTS_WELFARE',
      tiers: [
        { label: '수급자 등 여부(가. 수급자) 가점', points: 3 },
        { label: '수급자 등 여부(나. 지원대상 한부모 가족) 가점', points: 3 },
      ],
    });

    expect(getTierTexts(item)).toEqual([
      '수급자 등 여부(가. 수급자) 3점',
      '수급자 등 여부(나. 지원대상 한부모 가족) 3점',
    ]);
  });

  it('앞말을 떼면 드러나는 점수 표시도 뗀다', () => {
    const item = createItem({
      itemCode: 'POINTS_RESIDENCE_JOBSEEKER',
      tiers: [
        { label: '취업준비생 거주 3점: 해당 자치구 3년 이상 거주', points: 3 },
        { label: '취업준비생 거주 1점: 해당 자치구 3년 미만 거주', points: 1 },
      ],
    });

    expect(getTierTexts(item)).toEqual([
      '해당 자치구 3년 이상 거주 3점',
      '해당 자치구 3년 미만 거주 1점',
    ]);
  });

  it('감점은 음수로 보여 준다', () => {
    const item = createItem({
      itemCode: 'POINTS_PRIOR_CONTRACT',
      maxPoints: 0,
      tiers: [
        { label: '공사 국민임대주택 최근 1년 이내 계약 감점', points: -5 },
        { label: '공사 국민임대주택 최근 1년 초과 3년 이내 계약 감점', points: -3 },
      ],
    });

    expect(getTierTexts(item)).toEqual(['1년 이내 계약 −5점', '1년 초과 3년 이내 계약 −3점']);
  });

  it('구간이 하나이고 이름과 같으면 해당하면으로 쓴다', () => {
    const same = createItem({
      itemCode: 'POINTS_VULNERABLE',
      tiers: [{ label: '사회취약계층', points: 3 }],
    });
    const other = createItem({
      itemCode: 'POINTS_PARENT_CHILD_SUPPORT',
      tiers: [{ label: '부모·자녀간 육아 지원세대(동일단지)', points: 3 }],
    });

    expect(getTierTexts(same)).toEqual(['해당하면 3점']);
    expect(getTierTexts(other)).toEqual(['부모·자녀간 육아 지원세대(동일단지) 3점']);
  });

  it('받은 점수의 구간이 하나면 강조한다', () => {
    const item = createItem({
      itemCode: 'POINTS_RESIDENCE',
      state: 'SCORED',
      points: 2,
      tiers: [
        { label: '거주 1년', points: 1 },
        { label: '거주 3년', points: 2 },
      ],
    });

    expect(createPointsRows([item])[0].tiers.map((tier) => tier.isActive)).toEqual([false, true]);
  });

  it('같은 점수 구간이 둘이면 강조하지 않는다', () => {
    const item = createItem({
      itemCode: 'POINTS_WELFARE',
      state: 'SCORED',
      points: 3,
      tiers: [
        { label: '수급자', points: 3 },
        { label: '한부모 가족', points: 3 },
      ],
    });

    expect(createPointsRows([item])[0].tiers.map((tier) => tier.isActive)).toEqual([false, false]);
  });

  it('구간이 없는 응답은 표 없이 그린다', () => {
    expect(getTierTexts(createItem({ itemCode: 'POINTS_RESIDENCE' }))).toEqual([]);
  });
});

describe('접은 줄의 내 구간', () => {
  function getActiveLabel(item: PointsItem): string | null {
    return createPointsRows([item])[0].activeTierLabel;
  }

  it('구간이 하나로 정해지면 그 이름을 쓴다', () => {
    const item = createItem({
      itemCode: 'POINTS_RESIDENCE',
      state: 'SCORED',
      points: 2,
      tiers: [
        { label: '거주 1년', points: 1 },
        { label: '거주 3년', points: 2 },
      ],
    });

    expect(getActiveLabel(item)).toBe('3년');
  });

  it('같은 점수 구간이 둘이면 비운다', () => {
    const item = createItem({
      itemCode: 'POINTS_WELFARE',
      state: 'SCORED',
      points: 3,
      tiers: [
        { label: '수급자', points: 3 },
        { label: '한부모 가족', points: 3 },
      ],
    });

    expect(getActiveLabel(item)).toBeNull();
  });

  it('아직 점수를 못 받았으면 비운다', () => {
    const item = createItem({
      itemCode: 'POINTS_RESIDENCE',
      state: 'UNDETERMINED',
      tiers: [
        { label: '거주 1년', points: 1 },
        { label: '거주 3년', points: 2 },
      ],
    });

    expect(getActiveLabel(item)).toBeNull();
  });

  it('구간 이름이 항목 이름과 같으면 비운다', () => {
    const item = createItem({
      itemCode: 'POINTS_DISABLED',
      state: 'SCORED',
      points: 3,
      tiers: [{ label: '장애인', points: 3 }],
    });

    expect(getTierTexts(item)).toEqual(['해당하면 3점']);
    expect(getActiveLabel(item)).toBeNull();
  });
});

describe('하나만 인정 묶음', () => {
  const newlywed = createItem({
    itemCode: 'POINTS_NEWLYWED',
    title: '배점기준 ④',
    exclusiveGroup: '배점기준 ④',
    proofDocumentNames: ['혼인관계증명서'],
    tiers: [{ label: '신혼부부(혼인기간 7년 이내)', points: 3 }],
  });
  const singleParent = createItem({
    itemCode: 'POINTS_SINGLE_PARENT',
    title: '배점기준 ④',
    exclusiveGroup: '배점기준 ④',
    proofDocumentNames: ['한부모가족 증명서', '혼인관계증명서'],
    tiers: [{ label: '한부모가족(6세 이하 자녀)', points: 3 }],
  });
  const residence = createItem({ itemCode: 'POINTS_RESIDENCE' });

  it('공주 배점기준 ④를 가구 유형 한 줄로 묶는다', () => {
    const rows = createPointsRows([residence, newlywed, singleParent]);

    expect(rows.map((row) => row.name)).toEqual(['거주 기간', '가구 유형']);
    expect(rows[1].isExclusive).toBe(true);
    expect(rows[1].tiers.map((tier) => `${tier.label} ${tier.pointsText}`)).toEqual([
      '신혼부부 3점',
      '한부모가족 3점',
    ]);
    expect(rows[1].proofDocumentNames).toEqual(['혼인관계증명서', '한부모가족 증명서']);
  });

  it('점수를 받은 항목이 줄을 대표한다', () => {
    const scored = { ...singleParent, state: 'SCORED' as const, points: 3 };

    const [row] = createPointsRows([newlywed, scored]);

    expect(row.leadItem.itemCode).toBe('POINTS_SINGLE_PARENT');
    expect(row.tiers.map((tier) => tier.isActive)).toEqual([false, true]);
  });

  it('묶음에 항목이 하나면 보통 줄이다', () => {
    const [row] = createPointsRows([newlywed]);

    expect(row.isExclusive).toBe(false);
    expect(row.name).toBe('신혼부부');
  });
});
