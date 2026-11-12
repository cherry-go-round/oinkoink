import {
  getFareText,
  getInitialPlaceForm,
  getLegColor,
  getLegWeight,
  getModeLabel,
  getModeTossface,
  getRouteBadge,
  getRouteSummary,
  getRouteTitle,
} from './commuteDisplay';
import {
  createMockPlace,
  deleteMockPlace,
  findMockCommute,
  listMockPlaces,
  resetMockPlaces,
  searchMockPlaces,
  updateMockPlace,
} from './mocks';
import type { CommuteLeg, MemberPlace } from './types';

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

  test('수단 그림. 모르는 수단은 null', () => {
    expect(getModeTossface('WALK')).toBe('walk');
    expect(getModeTossface('SUBWAY')).toBe('station');
    expect(getModeTossface('BUS')).toBe('bus');
    expect(getModeTossface('EXPRESSBUS')).toBe('side-bus');
    expect(getModeTossface('UFO')).toBeNull();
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

describe('장소 시트 처음 값(-637)', () => {
  const office: MemberPlace = {
    placeId: '1',
    label: '직장',
    name: '강남역 2호선',
    address: '서울 강남구 강남대로 지하 396',
    latitude: 37.4979,
    longitude: 127.0276,
  };

  test('추가면 안 쓴 첫 기본 이름을 고르고 위치는 비운다', () => {
    expect(getInitialPlaceForm([], null)).toEqual({
      presetLabel: '직장',
      customLabel: '',
      candidate: null,
    });
    expect(getInitialPlaceForm(['직장'], null).presetLabel).toBe('학교');
    expect(getInitialPlaceForm(['직장', '학교'], null).presetLabel).toBeNull();
  });

  test('고치기면 그 장소의 이름과 위치를 채운다', () => {
    expect(getInitialPlaceForm(['학교'], office)).toEqual({
      presetLabel: '직장',
      customLabel: '',
      candidate: {
        name: '강남역 2호선',
        address: '서울 강남구 강남대로 지하 396',
        latitude: 37.4979,
        longitude: 127.0276,
        category: null,
      },
    });
  });

  test('기본 이름이 아니면 「직접 입력」 칸에 넣는다', () => {
    const form = getInitialPlaceForm([], { ...office, label: '본가' });
    expect(form.presetLabel).toBeNull();
    expect(form.customLabel).toBe('본가');
  });
});

describe('장소 고치기·지우기 mock(-637)', () => {
  beforeEach(() => resetMockPlaces());

  const request = (label: string) => ({
    label,
    name: '역삼역 2호선',
    address: null,
    latitude: 37.5007,
    longitude: 127.0365,
  });

  test('고치면 같은 id로 통째 바뀌고, 다른 장소와 같은 이름은 409', () => {
    const office = createMockPlace(request('직장'));
    createMockPlace(request('학교'));

    expect(updateMockPlace(office.placeId, request('직장')).placeId).toBe(office.placeId);
    expect(updateMockPlace(office.placeId, request('본사')).label).toBe('본사');
    expect(() => updateMockPlace(office.placeId, request('학교'))).toThrow('같은 이름');
    expect(() => updateMockPlace('999', request('본가'))).toThrow('찾지 못했습니다');
    expect(listMockPlaces().places.map((place) => place.label)).toEqual(['본사', '학교']);
  });

  test('지우면 목록에서 빠진다', () => {
    const office = createMockPlace(request('직장'));
    deleteMockPlace(office.placeId);
    expect(listMockPlaces().places).toEqual([]);
  });
});
