import { findHousingUnit, getHousingTabList, listHousingPins } from './housingTabList';
import type { NoticeComplex, RecruitUnit } from './types';

function unit(id: string, name: string, group: string | null = null): RecruitUnit {
  return {
    recruitUnitId: id,
    recruitGroup: group ? { id: `g-${group}`, name: group } : null,
    unitKind: 'COMPLEX',
    name,
    regionLabel: null,
    houseCount: 10,
    houseTypes: [],
    areaRange: null,
    depositRange: null,
    monthlyRentRange: null,
    rentStatus: null,
    rentConditional: false,
    houseListPublic: null,
    supportLimitMax: null,
  };
}

function complex(name: string, latitude: number | null = 37.5): NoticeComplex {
  return { name, latitude, longitude: latitude === null ? null : 127 };
}

const gangdong = unit('ru-1', '강동리엔파크 14단지', '신규 공급');
const banghwa = unit('ru-2', '방화스카이포레', '신규 공급');
const gongdeok = unit('ru-3', '공덕동 크로시티', '재공급');
const godeok = unit('ru-4', '고덕강일 8단지', '신규 공급');
const all = [gangdong, godeok, banghwa, gongdeok];

describe('주택 탭 목록 나누기', () => {
  it('내 유형 모집이 있는 주택은 모집 구분별로 위에, 없는 주택은 아래 접는 줄로 나눈다', () => {
    const list = getHousingTabList(all, [gangdong, banghwa, gongdeok]);

    expect(list.totalCount).toBe(4);
    expect(list.hasGroupNames).toBe(true);
    expect(list.offeredGroups.map((group) => group.name)).toEqual(['신규 공급', '재공급']);
    expect(list.offeredGroups[0].units.map((item) => item.recruitUnitId)).toEqual(['ru-1', 'ru-2']);
    expect(list.notOfferedUnits.map((item) => item.recruitUnitId)).toEqual(['ru-4']);
  });

  it('신청 유형을 모르면 접는 줄 없이 전체를 위에 둔다', () => {
    const list = getHousingTabList(all, null);

    expect(list.totalCount).toBe(4);
    expect(list.notOfferedUnits).toEqual([]);
    expect(list.offeredGroups.flatMap((group) => group.units)).toHaveLength(4);
  });

  it('위 주택은 내 신청 구분 목록의 값(금액)을 쓰고, 차례는 받은 그대로 둔다', () => {
    const banghwaForTrack = { ...banghwa, depositRange: { min: 1, max: 2 } };
    const list = getHousingTabList(all, [gangdong, banghwaForTrack]);

    expect(list.offeredGroups[0].units[0]).toBe(gangdong);
    expect(list.offeredGroups.flatMap((group) => group.units)).toContain(banghwaForTrack);
  });

  it('모집 구분이 없는 공고는 묶음 이름을 숨긴다', () => {
    const list = getHousingTabList([unit('a', 'A단지'), unit('b', 'B단지')], null);

    expect(list.hasGroupNames).toBe(false);
    expect(list.offeredGroups).toHaveLength(1);
  });
});

describe('주택 탭 지도 핀', () => {
  it('위 주택 → 아래 주택 순서이고, 맞는 단지 좌표가 없는 주택은 뺀다', () => {
    const list = getHousingTabList(all, [gangdong, banghwa, gongdeok]);
    const complexes = [
      complex('강동리엔파크 14단지'),
      complex('방화스카이포레', null),
      complex('공덕동 크로시티'),
      complex('고덕강일 8단지'),
    ];

    expect(listHousingPins(list, complexes)).toEqual([
      expect.objectContaining({ recruitUnitId: 'ru-1', isOffered: true }),
      expect.objectContaining({ recruitUnitId: 'ru-3', isOffered: true }),
      expect.objectContaining({ recruitUnitId: 'ru-4', isOffered: false }),
    ]);
  });

  it('지도 아래 카드에 보일 주택을 위·아래 목록에서 찾는다', () => {
    const list = getHousingTabList(all, [gangdong]);

    expect(findHousingUnit(list, 'ru-1')).toEqual({ unit: gangdong, isOffered: true });
    expect(findHousingUnit(list, 'ru-4')).toEqual({ unit: godeok, isOffered: false });
    expect(findHousingUnit(list, 'nope')).toBeUndefined();
  });
});
