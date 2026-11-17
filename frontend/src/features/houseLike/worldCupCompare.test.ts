import type { HouseLike, HouseLikeNearby } from './types';
import {
  findNearestStation,
  listDuelFacilities,
  listDuelRows,
  listLifestyleGroups,
} from './worldCupCompare';

const MAN = 10_000;

function createNearby(
  code: string,
  label: string,
  nearestName: string | null,
  nearestDistanceM: number | null,
): HouseLikeNearby {
  return { code, label, radiusM: 1000, count: 1, nearestName, nearestDistanceM };
}

function createHouse(name: string, house: Partial<HouseLike> = {}): HouseLike {
  return {
    recruitUnitId: `unit-${name}`,
    houseType: '26A',
    name,
    regionLabel: '서울특별시 강서구',
    exclusiveAreaM2: 29.09,
    rent: { deposit: 7_272 * MAN, monthlyRent: 26 * MAN },
    rentRange: null,
    rentConditional: false,
    saved: false,
    likedAt: '2026-11-13T09:00:00+09:00',
    complex: {
      name,
      address: null,
      latitude: null,
      longitude: null,
      nearby: [],
      photo: null,
    },
    ...house,
  };
}

function withNearby(name: string, nearby: HouseLikeNearby[], house: Partial<HouseLike> = {}) {
  const base = createHouse(name, house);
  return { ...base, complex: base.complex ? { ...base.complex, nearby } : null };
}

describe('findNearestStation', () => {
  it('역 이름 뒤 노선을 배지로 가른다', () => {
    const house = withNearby('가', [createNearby('SW8', '지하철역', '김포공항역 5호선', 450)]);

    expect(findNearestStation(house)).toEqual({
      lineBadges: ['5'],
      name: '김포공항역',
      distanceText: '450m',
    });
  });

  it('호선이 아닌 노선 이름도 배지로 줄인다', () => {
    expect(
      findNearestStation(withNearby('가', [createNearby('SW8', '지하철역', '갈매역 경춘선', 876)]))
        ?.lineBadges,
    ).toEqual(['경춘']);
    expect(
      findNearestStation(
        withNearby('가', [createNearby('SW8', '지하철역', '김포공항역 공항철도', 450)]),
      )?.lineBadges,
    ).toEqual(['공항']);
  });

  it('노선이 없으면 이름만 쓴다', () => {
    expect(
      findNearestStation(withNearby('가', [createNearby('SW8', '지하철역', '상일동역', 750)])),
    ).toEqual({ lineBadges: [], name: '상일동역', distanceText: '750m' });
  });

  it('1km 안에 역이 없으면 null', () => {
    expect(findNearestStation(withNearby('가', []))).toBeNull();
    expect(
      findNearestStation(withNearby('가', [createNearby('SW8', '지하철역', null, null)])),
    ).toBeNull();
  });
});

describe('listDuelRows', () => {
  it('나은 값 옆에만 차이를 적는다', () => {
    const mine = createHouse('가', {
      rent: { deposit: 7_272 * MAN, monthlyRent: 26 * MAN + 6_000 },
      exclusiveAreaM2: 29.09,
    });
    const rival = createHouse('나', {
      rent: { deposit: 10_440 * MAN, monthlyRent: 41 * MAN + 8_000 },
      exclusiveAreaM2: 36.71,
    });

    const rows = listDuelRows(mine, rival, 42, 51);
    expect(rows.map((row) => [row.label, row.value, row.differenceText])).toEqual([
      ['보증금', '7,272만 원', '3,168만 원 저렴'],
      ['월 임대료', '26만 6,000원', '15만 2,000원 저렴'],
      ['전용면적', '29.09㎡ · 9평', null],
      ['직장까지', '대중교통 42분', '9분 더 빠름'],
    ]);
    expect(listDuelRows(rival, mine, 51, 42)[2]).toMatchObject({
      value: '36.71㎡ · 11평',
      differenceText: '7.62㎡ 더 넓음',
    });
  });

  it('금액이 범위면 값만 보이고 차이는 적지 않는다', () => {
    const mine = createHouse('가', {
      rent: null,
      rentRange: { deposit: { min: 3_120 * MAN, max: 4_280 * MAN }, monthlyRent: null },
      rentConditional: true,
    });
    const rows = listDuelRows(mine, createHouse('나'), null, null);

    expect(rows[0]).toMatchObject({ value: '3,120만~4,280만 원', differenceText: null });
  });

  it('임대조건 행만 있고 금액이 없으면 「공고문 확인」, 아예 없으면 「정보 없음」', () => {
    const noticeOnly = createHouse('가', { rent: { deposit: null, monthlyRent: null } });
    expect(listDuelRows(noticeOnly, createHouse('나'), null, null)[0]).toMatchObject({
      value: '공고문 확인',
      isMissing: true,
    });

    const nothing = createHouse('가', { rent: null, rentRange: null });
    expect(listDuelRows(nothing, createHouse('나'), null, null)[1]).toMatchObject({
      value: '정보 없음',
      isMissing: true,
    });
  });

  it('출퇴근 장소가 없으면 직장까지 줄을 흐리게 둔다', () => {
    const rows = listDuelRows(createHouse('가'), createHouse('나'), null, null);
    expect(rows[3]).toMatchObject({ value: '정보 없음', differenceText: null, isMissing: true });
  });

  it('전용면적을 모르면 「정보 없음」', () => {
    const rows = listDuelRows(
      createHouse('가', { exclusiveAreaM2: null }),
      createHouse('나'),
      null,
      null,
    );
    expect(rows[2]).toMatchObject({ value: '정보 없음', isMissing: true });
  });
});

describe('listDuelFacilities', () => {
  const mine = withNearby('가', [
    createNearby('BUS', '버스 정류장', '방화역', 90),
    createNearby('MT1', '대형마트', '이마트', 820),
    createNearby('HP8', '병원', '○○의원', 380),
    createNearby('CS2', '편의점', 'CU', 210),
    createNearby('PS3', '어린이집', '햇살어린이집', 180),
  ]);
  const rival = withNearby('나', [
    createNearby('BUS', '버스 정류장', '상일동', 140),
    createNearby('HP8', '병원', '△△의원', 300),
    createNearby('CS2', '편의점', 'GS25', 90),
    createNearby('PS3', '어린이집', '별어린이집', 220),
  ]);

  it('버스·대형마트·병원과 신청 유형별 네 번째 칸을 만든다', () => {
    // 카드 칸이 좁아 버스 정류장은 Figma처럼 「버스」로 줄여 쓴다
    expect(listDuelFacilities(mine, rival, 'YOUTH').map((item) => item.label)).toEqual([
      '버스',
      '대형마트',
      '병원',
      '편의점',
    ]);
    expect(listDuelFacilities(mine, rival, 'NEWLYWED').map((item) => item.label)).toEqual([
      '버스',
      '대형마트',
      '병원',
      '어린이집',
    ]);
    expect(listDuelFacilities(mine, rival, null).map((item) => item.label)[3]).toBe('편의점');
  });

  it('가까운 쪽만 굵게 하고, 반경 밖이면 「1km 밖」', () => {
    const facilities = listDuelFacilities(mine, rival, 'YOUTH');
    expect(facilities[0]).toMatchObject({ distanceText: '90m', isCloser: true });
    // 상대에게 없는 종류는 내가 가까운 것으로 본다
    expect(facilities[1]).toMatchObject({ distanceText: '820m', isCloser: true });
    expect(facilities[2]).toMatchObject({ distanceText: '380m', isCloser: false });
    expect(listDuelFacilities(rival, mine, 'YOUTH')[1]).toMatchObject({
      distanceText: '1km 밖',
      isCloser: false,
      isMissing: true,
    });
  });
});

describe('listLifestyleGroups', () => {
  it('11가지를 다섯 묶음으로 나누고 양쪽 거리를 함께 준다', () => {
    const left = withNearby('가', [createNearby('SW8', '지하철역', '방화역 5호선', 450)]);
    const right = withNearby('나', [createNearby('SW8', '지하철역', '상일동역 5호선', 750)]);
    const groups = listLifestyleGroups(left, right);

    expect(groups.map((group) => group.title)).toEqual([
      '교통',
      '장보기',
      '의료',
      '아이·교육',
      '그 밖의 생활',
    ]);
    expect(groups.flatMap((group) => group.rows)).toHaveLength(11);
    expect(groups[0].rows[0]).toMatchObject({
      label: '지하철역',
      left: { distanceText: '450m', isCloser: true },
      right: { distanceText: '750m', isCloser: false },
    });
    expect(groups[0].rows[1].left).toMatchObject({ distanceText: '1km 밖', isMissing: true });
  });
});
