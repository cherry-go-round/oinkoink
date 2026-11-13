import { ApiError } from '@/api/apiError';

import {
  chooseWorldCupWinner,
  findCardFloorPlan,
  getAppealText,
  getHouseDistrict,
  getHouseSummaryLine,
  getHouseRentLine,
  getHouseRentText,
  getHouseTitle,
  getSaveErrorNotice,
  getSavedHouseDeadlineText,
  getWorldCupRoundLabel,
  getWorldCupStartLabel,
  startWorldCup,
} from './worldCup';
import type { HouseLike, HouseLikeNearby, SavedHouseItem } from './types';
import type { FloorPlanItem } from '@/features/noticeDetail/types';

function createPlan(
  fileId: string,
  houseType: string | null,
  complexName: string | null,
  imageUrl: string | null = `https://img/${fileId}.jpg`,
): FloorPlanItem {
  return {
    fileId,
    houseType,
    complexName,
    fileName: `${fileId}.jpg`,
    sourceName: '마이홈포털',
    sourceUrl: `https://src/${fileId}.jpg`,
    imageUrl,
    expiresAt: null,
  };
}

function createNearby(code: string, label: string, nearestDistanceM: number | null) {
  return {
    code,
    label,
    radiusM: 1000,
    count: nearestDistanceM === null ? 0 : 1,
    nearestName: nearestDistanceM === null ? null : '가까운 곳',
    nearestDistanceM,
  } satisfies HouseLikeNearby;
}

function createHouse(name: string, house: Partial<HouseLike> = {}): HouseLike {
  return {
    recruitUnitId: `unit-${name}`,
    houseType: '29',
    name,
    regionLabel: '서울특별시 강서구',
    exclusiveAreaM2: 29.09,
    rent: { deposit: 72_720_000, monthlyRent: 266_000 },
    rentRange: null,
    rentConditional: false,
    saved: false,
    likedAt: '2026-11-10T10:00:00+09:00',
    complex: null,
    ...house,
  };
}

// 개발 DB 과천지식정보타운 공고: 모집단위 이름은 「B04-1」, 기관 단지명은 이것이다(-608 안내)
const GWACHEON_COMPLEX = '과천지식정보타운 S12블록 행복주택';

function createComplex(name: string): NonNullable<HouseLike['complex']> {
  return { name, address: null, latitude: null, longitude: null, nearby: [], photo: null };
}

function withNearby(name: string, nearby: HouseLikeNearby[]): HouseLike {
  return createHouse(name, {
    complex: {
      name,
      address: null,
      latitude: 37.5,
      longitude: 127,
      nearby,
      photo: null,
    },
  });
}

describe('이상형 월드컵 대진', () => {
  it('찜 4개는 4강 두 판 → 결승 → 우승으로 끝난다', () => {
    const [a, b, c, d] = ['가', '나', '다', '라'].map((name) => createHouse(name));
    let state = startWorldCup([a, b, c, d]);
    expect(state.matches).toEqual([
      [a, b],
      [c, d],
    ]);
    expect(getWorldCupRoundLabel(state)).toBe('4강 · 1/2');

    state = chooseWorldCupWinner(state, b);
    expect(getWorldCupRoundLabel(state)).toBe('4강 · 2/2');
    state = chooseWorldCupWinner(state, c);
    expect(getWorldCupRoundLabel(state)).toBe('결승');
    expect(state.matches).toEqual([[b, c]]);

    state = chooseWorldCupWinner(state, c);
    expect(state.champion).toBe(c);
  });

  it('찜 3개는 첫 주택이 부전승으로 결승에 오른다', () => {
    const [a, b, c] = ['가', '나', '다'].map((name) => createHouse(name));
    let state = startWorldCup([a, b, c]);
    expect(state.matches).toEqual([[b, c]]);
    expect(getWorldCupRoundLabel(state)).toBe('4강 · 1/1');

    state = chooseWorldCupWinner(state, c);
    expect(state.matches).toEqual([[a, c]]);
    expect(getWorldCupRoundLabel(state)).toBe('결승');
  });

  it('찜 1개는 대결 없이 바로 우승이다', () => {
    const house = createHouse('가');
    expect(startWorldCup([house]).champion).toBe(house);
  });

  it('시작 버튼은 대진 크기로 이름을 붙인다', () => {
    expect(getWorldCupStartLabel(2)).toBe('결승 시작하기');
    expect(getWorldCupStartLabel(3)).toBe('4강 시작하기');
    expect(getWorldCupStartLabel(5)).toBe('8강 시작하기');
  });
});

describe('getAppealText', () => {
  it('이 주택이 가장 크게 이긴 생활환경 하나로 말한다', () => {
    const mine = withNearby('가', [
      createNearby('SW8', '지하철역', 300),
      createNearby('CS2', '편의점', 50),
    ]);
    const rival = withNearby('나', [
      createNearby('SW8', '지하철역', 600),
      createNearby('CS2', '편의점', 100),
    ]);
    expect(getAppealText(mine, rival)).toBe('제가 지하철역이 300m 더 가까워요!');
  });

  it('이긴 항목이 없거나 한쪽 값이 없으면 말풍선을 띄우지 않는다', () => {
    const mine = withNearby('가', [createNearby('SW8', '지하철역', null)]);
    const rival = withNearby('나', [createNearby('SW8', '지하철역', 600)]);
    expect(getAppealText(mine, rival)).toBeNull();
    expect(getAppealText(rival, mine)).toBeNull();
    expect(getAppealText(createHouse('다'), rival)).toBeNull();
  });
});

describe('카드 글자', () => {
  it('금액이 하나로 정해지면 그 값, 아니면 범위와 조건 표시', () => {
    expect(getHouseRentText(createHouse('가'))).toEqual({
      deposit: '7,272만 원',
      monthlyRent: '26만 6,000원',
      isConditional: false,
    });
    expect(
      getHouseRentText(
        createHouse('나', {
          rent: null,
          rentRange: {
            deposit: { min: 91_800_000, max: 97_200_000 },
            monthlyRent: null,
          },
          rentConditional: true,
        }),
      ),
    ).toEqual({ deposit: '9,180만~9,720만 원', monthlyRent: '공고에서 확인', isConditional: true });
  });

  it('저장한 주택 상자 금액 줄은 둘 다 모르면 한 마디로 줄인다', () => {
    expect(getHouseRentLine(createHouse('가'))).toBe('보증금 7,272만 원 · 월 26만 6,000원');
    expect(getHouseRentLine(createHouse('나', { rent: null }))).toBe('금액은 공고에서 확인');
  });

  it('제목은 단지 · 주택형(숫자뿐이면 ㎡), 자치구는 지역 마지막 낱말', () => {
    // Figma 09 04~04-3 「방화스카이포레 · 29㎡」. 실제 전용면적(29.09)이 아니라 주택형으로 가른다
    const house = createHouse('방화스카이포레');
    expect(getHouseTitle(house)).toBe('방화스카이포레 · 29㎡');
    // 같은 단지의 주택형끼리도, 면적이 없어도 구분된다(실서버 과천 S12)
    expect(getHouseTitle(createHouse('B04-1', { houseType: '16A', exclusiveAreaM2: null }))).toBe(
      'B04-1 · 16A',
    );
    expect(getHouseTitle(createHouse('강동', { houseType: '29S' }))).toBe('강동 · 29S');
    // 이름이 코드뿐이면 F1이 이어 준 기관 단지명을 앞에 붙인다(-767)
    expect(
      getHouseTitle(
        createHouse('B04-1', { houseType: '16A', complex: createComplex(GWACHEON_COMPLEX) }),
      ),
    ).toBe('과천지식정보타운 S12블록 B04-1 · 16A');
    expect(getHouseDistrict(house)).toBe('강서구');
    expect(getHouseDistrict(createHouse('가', { regionLabel: null }))).toBeNull();
  });

  it('찜 1개 팝업 한 줄은 자치구 · 전용면적 · 평이고 없는 칸은 뺀다', () => {
    expect(
      getHouseSummaryLine(
        createHouse('가', { regionLabel: '서울특별시 강동구', exclusiveAreaM2: 36.71 }),
      ),
    ).toBe('강동구 · 전용 36.71㎡ · 11평');
    expect(getHouseSummaryLine(createHouse('가', { regionLabel: null, exclusiveAreaM2: 26 }))).toBe(
      '전용 26㎡ · 8평',
    );
    expect(
      getHouseSummaryLine(
        createHouse('가', { regionLabel: '서울특별시 강서구', exclusiveAreaM2: null }),
      ),
    ).toBe('강서구');
  });
});

describe('getSavedHouseDeadlineText', () => {
  const item: SavedHouseItem = {
    noticeId: 'N-1',
    agency: 'SH',
    noticeTitle: '행복주택',
    corrected: false,
    recruitUnitId: 'unit-1',
    houseType: '29',
    savedAt: '2026-11-11T10:00:00+09:00',
    nextSchedule: {
      event: 'APPLY',
      point: 'END',
      sourceLabel: '청약 접수',
      dateStatus: 'FIXED',
      date: '2026-11-23',
      time: null,
    },
  };

  it('접수 마감까지 남은 날을 보인다', () => {
    expect(getSavedHouseDeadlineText(item, '2026-11-11T09:00:00+09:00')).toBe('접수 마감 D-12');
    expect(getSavedHouseDeadlineText(item, '2026-11-23T09:00:00+09:00')).toBe('접수 마감 D-day');
  });

  it('접수가 끝났으면 「접수 마감」', () => {
    expect(getSavedHouseDeadlineText({ ...item, nextSchedule: null }, '2026-11-11')).toBe(
      '접수 마감',
    );
  });
});

describe('getSaveErrorNotice', () => {
  it('찜이 풀린 주택(409)과 없어진 주택(404)은 문구를 나누고 월드컵을 닫는다', () => {
    expect(getSaveErrorNotice(new ApiError(409, 'HOUSE_NOT_LIKED', ''))).toEqual({
      message: '찜이 풀린 주택이라 저장하지 못했어요',
      shouldClose: true,
    });
    expect(getSaveErrorNotice(new ApiError(404, 'HOUSE_NOT_FOUND', ''))).toEqual({
      message: '공고가 바뀌어 이 주택을 저장할 수 없어요',
      shouldClose: true,
    });
  });

  it('그 밖의 오류는 그 자리에서 다시 누른다', () => {
    expect(getSaveErrorNotice(new ApiError(404, 'NOTICE_NOT_FOUND', ''))).toEqual({
      message: '저장하지 못했어요. 다시 시도해 주세요.',
      shouldClose: false,
    });
    expect(getSaveErrorNotice(new Error('network'))).toMatchObject({ shouldClose: false });
  });
});

describe('findCardFloorPlan', () => {
  it('picks the plan of the same house type, ignoring the 「(청년)」 suffix', () => {
    const plans = [createPlan('plan-36', '36A', null), createPlan('plan-26', '26A(청년)', null)];
    const house = createHouse('B04-1', { houseType: '26A' });

    expect(findCardFloorPlan(plans, house)?.fileId).toBe('plan-26');
  });

  it('keeps only plans of the joined complex when names are present', () => {
    const plans = [
      createPlan('plan-b4', '26A', '아양 B-4'),
      createPlan('plan-b6', '26A', '아양 B-6'),
    ];
    const house = createHouse('아양 B-6', {
      houseType: '26A',
      complex: {
        name: '아양 B-6',
        address: null,
        latitude: null,
        longitude: null,
        nearby: [],
        photo: null,
      },
    });

    expect(findCardFloorPlan(plans, house)?.fileId).toBe('plan-b6');
  });

  // 코드뿐인 이름(「B04-1」)은 지명이 없어 이름으로 못 고른다. 이어진 기관 단지명으로 다시 고른다(-767)
  it('falls back to the joined complex name when the unit name is only a code', () => {
    const plans = [
      createPlan('plan-other', '26A', '과천지식정보타운 S9블록'),
      createPlan('plan-s12', '26A', GWACHEON_COMPLEX),
    ];
    const house = createHouse('B04-1', {
      houseType: '26A',
      complex: createComplex(GWACHEON_COMPLEX),
    });

    expect(findCardFloorPlan(plans, house)?.fileId).toBe('plan-s12');
  });

  it('skips plans without a house type or without an image', () => {
    const plans = [createPlan('plan-all', null, null), createPlan('plan-26', '26A', null, null)];
    const house = createHouse('B04-1', { houseType: '26A' });

    expect(findCardFloorPlan(plans, house)).toBeUndefined();
  });
});
