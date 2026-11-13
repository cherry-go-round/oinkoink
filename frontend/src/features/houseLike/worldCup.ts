// 이상형 월드컵(04·04-1·04-2, -594) 계산. 대진·진행·우승은 FE 상태로만 한다(BE 호출 없음, 명세 F1 FE 연동 메모).
// 문구는 Jira -538 「11/09 화면 결정」·「11/10 카드 항목 결정」을 따른다.

import { ApiError } from '@/api/apiError';
import { calculatePyeong } from '@/features/noticeDetail/areaUnit';
import { getHouseTypeKey } from '@/features/noticeDetail/floorPlans';
import { getUnitDisplayName } from '@/features/noticeDetail/complexMap';
import { formatWon, formatWonRange } from '@/features/noticeDetail/labels';
import { listUnitPlansWithComplex } from '@/features/noticeDetail/photoSlides';
import type { FloorPlanItem } from '@/features/noticeDetail/types';
import { getAsOfDate, getDayDiff } from '@/utils/date';

import type { HouseLike, MoneyRange, SavedHouseItem } from './types';

export interface WorldCupState {
  /** 이번 판에 남은 주택 수(부전승 포함). 2면 결승 */
  roundSize: number;
  /** 이번 판에서 실제로 겨루는 짝 */
  matches: [HouseLike, HouseLike][];
  matchIndex: number;
  /** 이번 판에서 다음 판으로 올라간 주택. 부전승이 맨 앞이다 */
  winners: HouseLike[];
  /** 끝났으면 우승 주택 */
  champion: HouseLike | null;
}

function getBracketSize(count: number): number {
  let size = 2;
  while (size < count) {
    size *= 2;
  }
  return size;
}

function pairHouses(houses: readonly HouseLike[]): [HouseLike, HouseLike][] {
  const pairs: [HouseLike, HouseLike][] = [];
  for (let index = 0; index + 1 < houses.length; index += 2) {
    pairs.push([houses[index], houses[index + 1]]);
  }
  return pairs;
}

/**
 * 첫 판. 찜한 순서(오래된 것부터)로 짝을 짓고, 2의 거듭제곱이 아니면 앞쪽 주택이 부전승으로 올라간다
 * (3개 → 4강에서 첫 주택 부전승, 나머지 둘이 겨룸). 찜이 1개면 바로 우승이다(대결 없이 저장 확인).
 */
export function startWorldCup(likes: readonly HouseLike[]): WorldCupState {
  if (likes.length <= 1) {
    return { roundSize: 1, matches: [], matchIndex: 0, winners: [], champion: likes[0] ?? null };
  }
  const roundSize = getBracketSize(likes.length);
  const byeCount = roundSize - likes.length;
  return {
    roundSize,
    matches: pairHouses(likes.slice(byeCount)),
    matchIndex: 0,
    winners: likes.slice(0, byeCount),
    champion: null,
  };
}

/** 지금 대결에서 하나를 고른다. 판이 끝나면 다음 판으로, 하나만 남으면 우승이다. */
export function chooseWorldCupWinner(state: WorldCupState, winner: HouseLike): WorldCupState {
  const winners = [...state.winners, winner];
  if (state.matchIndex + 1 < state.matches.length) {
    return { ...state, matchIndex: state.matchIndex + 1, winners };
  }
  if (winners.length === 1) {
    return { ...state, winners, champion: winner };
  }
  return {
    roundSize: winners.length,
    matches: pairHouses(winners),
    matchIndex: 0,
    winners: [],
    champion: null,
  };
}

/** 대결 머리. 예: 「4강 · 1/2」, 「결승」 */
export function getWorldCupRoundLabel(state: WorldCupState): string {
  if (state.roundSize <= 2) {
    return '결승';
  }
  return `${state.roundSize}강 · ${state.matchIndex + 1}/${state.matches.length}`;
}

/** 시작 버튼. 예: 「4강 시작하기」, 둘이면 「결승 시작하기」 */
export function getWorldCupStartLabel(likeCount: number): string {
  const roundSize = getBracketSize(likeCount);
  return roundSize <= 2 ? '결승 시작하기' : `${roundSize}강 시작하기`;
}

/** 어필 한 마디에서 비교하는 생활환경(-538: 지하철역·버스 정류장·편의점·병원 가장 가까운 곳 거리). */
const APPEAL_CODES = ['SW8', 'BUS', 'CS2', 'HP8'];

function findNearestDistance(house: HouseLike, code: string): number | null {
  return house.complex?.nearby.find((item) => item.code === code)?.nearestDistanceM ?? null;
}

/**
 * 어필 한 마디(A안, 템플릿). 두 주택의 같은 종류 가장 가까운 곳 거리를 비교해 이 주택이 가장 크게 이긴 항목 하나로
 * 「제가 지하철역이 300m 더 가까워요!」를 만든다. 이긴 항목이 없거나 한쪽 값이 없으면 null(말풍선 없음).
 * 비교 종류 이름은 모두 받침으로 끝나 「이」를 붙인다.
 */
export function getAppealText(house: HouseLike, rival: HouseLike): string | null {
  let best: { label: string; difference: number } | null = null;
  for (const code of APPEAL_CODES) {
    const mine = findNearestDistance(house, code);
    const theirs = findNearestDistance(rival, code);
    if (mine === null || theirs === null || mine >= theirs) {
      continue;
    }
    const difference = Math.round(theirs - mine);
    const label = house.complex?.nearby.find((item) => item.code === code)?.label;
    if (label && difference > 0 && (best === null || difference > best.difference)) {
      best = { label, difference };
    }
  }
  return best
    ? `제가 ${best.label}이 ${best.difference.toLocaleString('ko-KR')}m 더 가까워요!`
    : null;
}

export interface HouseRentText {
  deposit: string;
  monthlyRent: string;
  /** 하나로 정하지 못해 범위로 보일 때 「조건에 따라 달라요」 */
  isConditional: boolean;
}

function formatRangeOrNull(range: MoneyRange | null): string | null {
  return range ? formatWonRange(range) : null;
}

const RENT_FALLBACK = '공고에서 확인';

/** 카드 보증금·월세. `rent`, 없으면 `rentRange`. 값이 없으면 「공고에서 확인」 */
export function getHouseRentText(house: HouseLike): HouseRentText {
  const fallback = RENT_FALLBACK;
  if (house.rent) {
    return {
      deposit: house.rent.deposit !== null ? formatWon(house.rent.deposit) : fallback,
      monthlyRent: house.rent.monthlyRent !== null ? formatWon(house.rent.monthlyRent) : fallback,
      isConditional: false,
    };
  }
  return {
    deposit: formatRangeOrNull(house.rentRange?.deposit ?? null) ?? fallback,
    monthlyRent: formatRangeOrNull(house.rentRange?.monthlyRent ?? null) ?? fallback,
    isConditional: house.rentConditional,
  };
}

/** 저장한 주택 상자(06)의 금액 한 줄. 예: 「보증금 3,120만 원 · 월 12만 원」. 둘 다 모르면 「금액은 공고에서 확인」 */
export function getHouseRentLine(house: HouseLike): string {
  const rent = getHouseRentText(house);
  if (rent.deposit === RENT_FALLBACK && rent.monthlyRent === RENT_FALLBACK) {
    return '금액은 공고에서 확인';
  }
  return [
    `보증금 ${rent.deposit}`,
    `월 ${rent.monthlyRent}`,
    rent.isConditional ? '조건에 따라 달라요' : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
}

/**
 * 카드 제목 「단지 · 주택형」. 예: 「방화스카이포레 · 29㎡」, 「과천지식정보타운 S12블록 행복주택 B04-1 · 16A」.
 * 단지는 화면 이름(`getUnitDisplayName`, -767)이라 코드뿐인 이름에는 F1이 이어 준 기관 단지명이 앞에 붙는다.
 * 찜 하나가 단지 × 주택형이라(-538 「11/09 결정」, Figma 09 04~04-3) 실제 전용면적이 아니라 주택형으로 가른다.
 * 실제 전용면적은 저장 확인의 「전용면적」 줄에 따로 보인다(-560).
 */
export function getHouseTitle(house: HouseLike): string {
  return `${getHouseName(house)} · ${getHouseTypeLabel(house.houseType)}`;
}

/** 주택형 없이 단지 이름만. 찜 1개 팝업 한 줄에 쓴다(Figma 05-2 확정 `2311:21057`, -769) */
export function getHouseName(house: HouseLike): string {
  return getUnitDisplayName(house.name, house.complex?.name);
}

/** 주택형 표기. 숫자뿐이면(「29」) 「29㎡」, 그 밖(「26A」·「29S」)은 원문 그대로 */
function getHouseTypeLabel(houseType: string): string {
  return /^\d+(\.\d+)?$/.test(houseType) ? `${houseType}㎡` : houseType;
}

/**
 * 카드 사진 묶음에 넣을 평면도 한 장(-739, -608 FE 안내 5-1절). 주택 상세와 같은 규칙으로 이 모집단위 단지의 평면도를
 * 고르고(`listUnitPlansWithComplex`: 이름으로 못 고르면 F1이 이어 준 단지 이름으로, -767), 평면도에 단지 이름이
 * 있으면 F1이 이어 준 단지(`complex.name`)와 같은 것만 남긴 뒤,
 * 주택형이 같은 첫 장이다. 주택형 없는 「단지 평면도」와 받지 못한 평면도(`imageUrl` 없음)는 쓰지 않는다.
 */
export function findCardFloorPlan(
  floorPlans: readonly FloorPlanItem[],
  house: HouseLike,
): FloorPlanItem | undefined {
  let plans = listUnitPlansWithComplex(floorPlans, house.name, house.complex);
  const complexName = house.complex?.name;
  if (complexName && plans.some((plan) => plan.complexName)) {
    plans = plans.filter((plan) => plan.complexName === complexName);
  }
  const key = getHouseTypeKey(house.houseType);
  return plans.find(
    (plan) => plan.imageUrl && plan.houseType && getHouseTypeKey(plan.houseType) === key,
  );
}

/** 제목 오른쪽 자치구. 「서울특별시 강서구」 → 「강서구」. 모르면 null */
export function getHouseDistrict(house: HouseLike): string | null {
  const parts = house.regionLabel?.split(' ').filter(Boolean) ?? [];
  return parts.length > 1 ? parts[parts.length - 1] : (parts[0] ?? null);
}

/**
 * 찜 1개 팝업의 주택 한 줄(-769). 「강동구 · 전용 36.71㎡ · 11평」. 값이 없는 칸은 뺀다.
 * 찜(F1)에는 동이 없어 자치구까지만 쓴다.
 */
export function getHouseSummaryLine(house: HouseLike): string {
  const area = house.exclusiveAreaM2;
  return [
    getHouseDistrict(house),
    area !== null ? `전용 ${area}㎡` : null,
    area !== null ? `${calculatePyeong(area)}평` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
}

/**
 * 저장 완료(04-3)의 접수 마감 글자. F6 `nextSchedule`이 `null`이면 접수가 끝나 「접수 마감」,
 * 확정 날짜면 「접수 마감 D-12」(오늘이면 D-day), 날짜가 정해지지 않았으면 「접수 마감 · 추후 공지」.
 */
export function getSavedHouseDeadlineText(item: SavedHouseItem, asOf: string): string {
  const schedule = item.nextSchedule;
  if (!schedule) {
    return '접수 마감';
  }
  if (schedule.dateStatus !== 'FIXED' || schedule.date === null) {
    return `접수 마감 · ${schedule.dateStatus === 'TBD' ? '추후 공지' : '개별 안내'}`;
  }
  const daysLeft = getDayDiff(getAsOfDate(asOf), schedule.date);
  if (daysLeft < 0) {
    return '접수 마감';
  }
  return daysLeft === 0 ? '접수 마감 D-day' : `접수 마감 D-${daysLeft}`;
}

export interface SaveErrorNotice {
  message: string;
  /** 다시 눌러도 실패하는 경우라 토스트 뒤 월드컵을 닫는다 */
  shouldClose: boolean;
}

/**
 * 04-2 「저장하기」(F4) 실패 안내(-561). 월드컵 중 다른 곳에서 찜을 풀었거나(409 `HOUSE_NOT_LIKED`)
 * 공고가 바뀌어 주택이 없어지면(404 `HOUSE_NOT_FOUND`) 다시 눌러도 실패하므로 월드컵을 닫는다.
 */
export function getSaveErrorNotice(error: unknown): SaveErrorNotice {
  if (error instanceof ApiError && error.code === 'HOUSE_NOT_LIKED') {
    return { message: '찜이 풀린 주택이라 저장하지 못했어요', shouldClose: true };
  }
  if (error instanceof ApiError && error.code === 'HOUSE_NOT_FOUND') {
    return { message: '공고가 바뀌어 이 주택을 저장할 수 없어요', shouldClose: true };
  }
  return { message: '저장하지 못했어요. 다시 시도해 주세요.', shouldClose: false };
}
