// 내 장소(U6~U10)·출퇴근 경로(A29) mock(-627). 앱이 켜져 있는 동안 장소를 메모리에 둔다.
// 경로는 11/10 로컬 실호출(강동리엔파크 11단지 → 강남역) 응답을 줄인 것이다.

import { ApiError } from '@/api/apiError';

import type {
  CommuteItem,
  CommuteOrigin,
  CommuteResponse,
  MemberPlace,
  PlaceCandidate,
  PlaceSaveRequest,
} from './types';

const PLACE_LIMIT = 5;

let mockPlaces: MemberPlace[] = [];
let nextPlaceId = 1;

/** 테스트에서 장소 목록을 비운다. */
export function resetMockPlaces(): void {
  mockPlaces = [];
  nextPlaceId = 1;
}

/** U6 */
export function listMockPlaces(): { places: MemberPlace[] } {
  return { places: mockPlaces };
}

/** U7. 같은 이름·5개 초과는 서버처럼 409다. */
export function createMockPlace(request: PlaceSaveRequest): MemberPlace {
  if (mockPlaces.some((place) => place.label === request.label)) {
    throw new ApiError(409, 'PLACE_LABEL_DUPLICATED', '같은 이름의 장소가 이미 있습니다.');
  }
  if (mockPlaces.length >= PLACE_LIMIT) {
    throw new ApiError(409, 'PLACE_LIMIT_EXCEEDED', '장소는 5개까지 저장할 수 있습니다.');
  }
  const place: MemberPlace = { placeId: String(nextPlaceId++), ...request };
  mockPlaces = [...mockPlaces, place];
  return place;
}

/** U8. 다른 장소와 이름이 겹치면 409, 없으면 404(서버와 같음, -637) */
export function updateMockPlace(placeId: string, request: PlaceSaveRequest): MemberPlace {
  if (!mockPlaces.some((place) => place.placeId === placeId)) {
    throw new ApiError(404, 'PLACE_NOT_FOUND', '장소를 찾지 못했습니다.');
  }
  if (mockPlaces.some((place) => place.placeId !== placeId && place.label === request.label)) {
    throw new ApiError(409, 'PLACE_LABEL_DUPLICATED', '같은 이름의 장소가 이미 있습니다.');
  }
  const updated: MemberPlace = { placeId, ...request };
  mockPlaces = mockPlaces.map((place) => (place.placeId === placeId ? updated : place));
  return updated;
}

/** U9 */
export function deleteMockPlace(placeId: string): null {
  if (!mockPlaces.some((place) => place.placeId === placeId)) {
    throw new ApiError(404, 'PLACE_NOT_FOUND', '장소를 찾지 못했습니다.');
  }
  mockPlaces = mockPlaces.filter((place) => place.placeId !== placeId);
  return null;
}

const MOCK_CANDIDATES: PlaceCandidate[] = [
  {
    name: '강남역 2호선',
    address: '서울 강남구 강남대로 지하 396',
    latitude: 37.4979,
    longitude: 127.0276,
    category: '지하철역',
  },
  {
    name: '역삼역 2호선',
    address: '서울 강남구 테헤란로 지하 156',
    latitude: 37.5006744185994,
    longitude: 127.03646946847,
    category: '지하철역',
  },
  {
    name: '건국대학교 서울캠퍼스',
    address: '서울 광진구 능동로 120',
    latitude: 37.5418772,
    longitude: 127.0782087,
    category: '학교',
  },
  // 화면 확인용: 1시간 넘는 경로(-752)·경로 없음·불러오기 실패
  {
    name: '먼 회사 세종청사',
    address: '1시간 넘는 경로 확인용',
    latitude: 36.5,
    longitude: 127.26,
    category: null,
  },
  {
    name: '경로 없는 섬마을',
    address: '경로 없음 확인용',
    latitude: 33.3,
    longitude: 126.2,
    category: null,
  },
  {
    name: '불러오기 실패 회사',
    address: '실패 확인용',
    latitude: 37.4,
    longitude: 127.1,
    category: null,
  },
];

/** U10. 이름·주소에 검색어가 들어간 후보. 「검색실패」면 503이다. */
export function searchMockPlaces(query: string): { places: PlaceCandidate[] } {
  if (query.includes('검색실패')) {
    throw new ApiError(503, 'PLACE_SEARCH_UNAVAILABLE', '지금은 장소를 검색할 수 없습니다.');
  }
  const word = query.trim();
  return {
    places: MOCK_CANDIDATES.filter(
      (candidate) => candidate.name.includes(word) || (candidate.address ?? '').includes(word),
    ),
  };
}

const MOCK_ROUTE: Omit<CommuteItem, 'key'> = {
  status: 'OK',
  totalMinutes: 45,
  transferCount: 2,
  walkMinutes: 14,
  fare: 2050,
  legs: [
    {
      mode: 'WALK',
      minutes: 6,
      routeName: null,
      routeColor: null,
      startName: '출발지',
      endName: '미사우체국',
    },
    {
      mode: 'BUS',
      minutes: 10,
      routeName: '일반:87',
      routeColor: '53B332',
      startName: '미사우체국',
      endName: '중앙보훈병원역1번출구',
    },
    {
      mode: 'WALK',
      minutes: 1,
      routeName: null,
      routeColor: null,
      startName: '중앙보훈병원역1번출구',
      endName: '중앙보훈병원',
    },
    {
      mode: 'SUBWAY',
      minutes: 13,
      routeName: '수도권9호선(급행)',
      routeColor: 'BDB092',
      startName: '중앙보훈병원',
      endName: '종합운동장',
    },
    {
      mode: 'WALK',
      minutes: 6,
      routeName: null,
      routeColor: null,
      startName: '종합운동장',
      endName: '종합운동장',
    },
    {
      mode: 'SUBWAY',
      minutes: 8,
      routeName: '수도권2호선',
      routeColor: '009D3E',
      startName: '종합운동장',
      endName: '강남',
    },
    {
      mode: 'WALK',
      minutes: 1,
      routeName: null,
      routeColor: null,
      startName: '강남',
      endName: '도착지',
    },
  ],
};

/** 1시간 넘는 경로(-752). 첫 지하철 구간만 59분 늘려 모두 104분(「1시간 44분」)이다. */
const LONG_SUBWAY_INDEX = MOCK_ROUTE.legs.findIndex((leg) => leg.mode === 'SUBWAY');
const LONG_ROUTE: Omit<CommuteItem, 'key'> = {
  ...MOCK_ROUTE,
  totalMinutes: 104,
  legs: MOCK_ROUTE.legs.map((leg, index) =>
    index === LONG_SUBWAY_INDEX ? { ...leg, minutes: leg.minutes + 59 } : leg,
  ),
};

const EMPTY_ROUTE = {
  totalMinutes: null,
  transferCount: null,
  walkMinutes: null,
  fare: null,
  legs: [],
};

/** A29. 장소 이름으로 경로 없음·실패를 흉내 낸다. */
export function findMockCommute(body: {
  placeId: string;
  origins: CommuteOrigin[];
}): CommuteResponse {
  const place = mockPlaces.find((candidate) => candidate.placeId === body.placeId);
  if (!place) {
    throw new ApiError(404, 'PLACE_NOT_FOUND', '장소를 찾지 못했습니다.');
  }
  return {
    provider: 'TMAP',
    departAt: '2026-11-11T08:00:00+09:00',
    place: { placeId: place.placeId, label: place.label, name: place.name },
    items: body.origins.map((origin) => {
      if (place.name.includes('경로 없는')) {
        return { key: origin.key, status: 'NO_ROUTE', ...EMPTY_ROUTE };
      }
      if (place.name.includes('실패')) {
        return { key: origin.key, status: 'UNAVAILABLE', ...EMPTY_ROUTE };
      }
      if (place.name.startsWith('먼 ')) {
        return { key: origin.key, ...LONG_ROUTE };
      }
      return { key: origin.key, ...MOCK_ROUTE };
    }),
  };
}
