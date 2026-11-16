import { getHousingTabList } from '@/features/noticeDetail/housingTabList';
import type { RecruitUnit } from '@/features/noticeDetail/types';

import { getHousePickList } from './housePick';
import type { HouseLike } from './types';

function createUnit(recruitUnitId: string, unit: Partial<RecruitUnit> = {}): RecruitUnit {
  return {
    recruitUnitId,
    recruitGroup: null,
    unitKind: null,
    name: `단지 ${recruitUnitId}`,
    regionLabel: null,
    houseCount: 8,
    houseTypes: ['26A'],
    areaRange: { min: 29, max: 29 },
    depositRange: null,
    monthlyRentRange: null,
    rentStatus: null,
    rentConditional: false,
    houseListPublic: null,
    supportLimitMax: null,
    ...unit,
  };
}

function createLike(recruitUnitId: string, houseType: string): HouseLike {
  return {
    recruitUnitId,
    houseType,
    name: `단지 ${recruitUnitId}`,
    regionLabel: null,
    exclusiveAreaM2: null,
    rent: null,
    rentRange: null,
    rentConditional: false,
    saved: false,
    likedAt: '2026-11-16T10:00:00+09:00',
    complex: null,
  };
}

const getName = (unit: RecruitUnit) => unit.name;

describe('getHousePickList', () => {
  it('찜한 단지를 처음 찜한 순서로 먼저 두고, 나머지는 주택 탭 순서', () => {
    const units = [createUnit('a'), createUnit('b'), createUnit('c'), createUnit('d')];
    const list = getHousingTabList(units, null);
    const likes = [createLike('c', '26A'), createLike('b', '26A'), createLike('c', '32A')];

    const { complexes } = getHousePickList(list, likes, getName);

    expect(complexes.map((complex) => complex.unit.recruitUnitId)).toEqual(['c', 'b', 'a', 'd']);
    expect(complexes.map((complex) => complex.likeCount)).toEqual([2, 1, 0, 0]);
  });

  it('내 유형으로 신청할 수 없는 단지는 접는 줄로, 누를 수 없다', () => {
    const units = [createUnit('a'), createUnit('b')];
    const list = getHousingTabList(units, [units[0]]);

    const { complexes, foldedComplexes } = getHousePickList(list, [], getName);

    expect(complexes.map((complex) => complex.unit.recruitUnitId)).toEqual(['a']);
    expect(foldedComplexes).toHaveLength(1);
    expect(foldedComplexes[0]).toMatchObject({ isPickable: false });
  });

  it('찜할 주택형이 없는 단지는 누를 수 없고, 줄 아래 글자에 주택형 개수를 빼고 보인다', () => {
    const list = getHousingTabList(
      [createUnit('a', { houseTypes: [], areaRange: { min: 26, max: 39 }, houseCount: 5 })],
      null,
    );

    const [complex] = getHousePickList(list, [], getName).complexes;

    expect(complex.isPickable).toBe(false);
    expect(complex.metaText).toBe('전용 26~39㎡ · 5호');
  });

  it('줄 아래 글자는 주택형 개수 · 전용면적 · 호수', () => {
    const list = getHousingTabList([createUnit('a', { houseTypes: ['26A', '32A', '39A'] })], null);

    expect(getHousePickList(list, [], getName).complexes[0].metaText).toBe(
      '주택형 3개 · 전용 29㎡ · 8호',
    );
  });
});
