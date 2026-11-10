import {
  getFareText,
  getLegColor,
  getLegWeight,
  getModeLabel,
  getRouteBadge,
  getRouteSummary,
  getRouteTitle,
} from './commuteDisplay';
import { createMockPlace, findMockCommute, resetMockPlaces, searchMockPlaces } from './mocks';
import type { CommuteLeg } from './types';

const walk: CommuteLeg = {
  mode: 'WALK',
  minutes: 0,
  routeName: null,
  routeColor: null,
  startName: '출발지',
  endName: '역',
};

describe('경로 카드 문장', () => {
  test('시간 문장은 장소 이름과 분이다', () => {
    expect(getRouteTitle('직장', 27)).toBe('직장까지 27분 걸려요');
  });

  test('요금을 모르면 줄을 숨긴다', () => {
    expect(getFareText(1550)).toBe('요금 1,550원');
    expect(getFareText(null)).toBeNull();
  });

  test('환승·도보 요약', () => {
    expect(getRouteSummary(0, 5)).toBe('환승 없음 · 도보 5분');
    expect(getRouteSummary(2, 14)).toBe('환승 2회 · 도보 14분');
  });

  test('수단 이름과 노선 배지', () => {
    expect(getModeLabel('SUBWAY')).toBe('지하철');
    expect(getModeLabel('UFO')).toBe('이동');
    expect(getRouteBadge('간선:472')).toBe('472');
    expect(getRouteBadge('수도권2호선')).toBe('2호선');
    expect(getRouteBadge('수도권9호선(급행)')).toBe('9호선(급행)');
    expect(getRouteBadge(null)).toBeNull();
  });

  test('구간 색과 비율', () => {
    expect(getLegColor(walk)).toBe('#C5CAD1');
    expect(getLegColor({ ...walk, mode: 'SUBWAY', routeColor: '009D3E' })).toBe('#009D3E');
    expect(getLegColor({ ...walk, mode: 'BUS', routeColor: 'not-a-color' })).toBe('#19244D');
    expect(getLegWeight(walk)).toBe(1);
  });
});

describe('장소·경로 mock', () => {
  beforeEach(() => resetMockPlaces());

  test('같은 이름은 409, 저장한 장소로 경로를 준다', () => {
    const place = createMockPlace({
      label: '직장',
      name: '강남역 2호선',
      address: null,
      latitude: 37.4979,
      longitude: 127.0276,
    });
    expect(() =>
      createMockPlace({ label: '직장', name: 'x', address: null, latitude: 37.5, longitude: 127 }),
    ).toThrow('같은 이름');

    const response = findMockCommute({
      placeId: place.placeId,
      origins: [{ key: 'a', latitude: 37.55, longitude: 127.18 }],
    });
    expect(response.place.label).toBe('직장');
    expect(response.items[0]?.status).toBe('OK');
  });

  test('검색은 이름에 검색어가 든 후보만, 「검색실패」면 503', () => {
    expect(searchMockPlaces('역삼').places.map((place) => place.name)).toEqual(['역삼역 2호선']);
    expect(() => searchMockPlaces('검색실패')).toThrow('검색할 수 없습니다');
  });
});
