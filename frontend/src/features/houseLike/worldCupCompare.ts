// 이상형 월드컵 대결·생활환경 비교 계산(-790). 두 주택을 같은 기준으로 견줘 카드 줄·차이 글자·시설 칸을 만든다.
// 값은 찜 목록(F1)이 준 것만 쓴다. F1은 시설마다 가장 가까운 곳 1곳만 주고, 그 밖은 「1km 밖」으로만 보인다.

import { formatDuration } from '@/features/commute/commuteDisplay';
import { calculatePyeong } from '@/features/noticeDetail/areaUnit';
import { formatWon, formatWonRange } from '@/features/noticeDetail/labels';
import type { ApplicantType } from '@/features/noticeDetail/types';

import type { HouseLike, MoneyRange } from './types';

/** 값이 아예 없을 때 */
const NO_VALUE_TEXT = '정보 없음';
/** 공고문에만 있어 숫자로 받지 못했을 때 */
const NOTICE_ONLY_TEXT = '공고문 확인';
/** 반경(지하철·시설 1km, 버스 500m) 밖 */
const OUT_OF_RANGE_TEXT = '1km 밖';
/** 1km 안에 역이 없을 때 가까운 역 자리에 적는 글. 생활환경 비교 시트와 같은 말이다(-790) */
export const NO_STATION_TEXT = `지하철역 ${OUT_OF_RANGE_TEXT}`;

/** 대결 카드 주변 시설 네 번째 칸: 청년·대학생은 편의점, 신혼부부·한부모는 어린이집(Figma 확정 메모 11/13) */
const FAMILY_APPLICANT_TYPES: readonly ApplicantType[] = ['NEWLYWED', 'SINGLE_PARENT'];

/** 대결 카드 시설 칸의 짧은 이름(Figma `2294:20111`: 「버스」). 칸이 좁아 시트보다 줄여 쓴다 */
const SHORT_PLACE_LABELS: Record<string, string> = {
  BUS: '버스',
};

/** 생활환경 종류 이름. F1이 그 종류를 주지 않아도 줄 이름은 보여야 해서 코드에 둔다 */
const PLACE_LABELS: Record<string, string> = {
  SW8: '지하철역',
  BUS: '버스 정류장',
  MT1: '대형마트',
  CS2: '편의점',
  HP8: '병원',
  PM9: '약국',
  PS3: '어린이집',
  SC4: '학교',
  CE7: '카페',
  BK9: '은행',
  PO3: '공공기관',
};

export interface DuelRow {
  label: string;
  value: string;
  /** 상대보다 나을 때만. 예: 「15만 2,000원 저렴」. 한쪽이라도 숫자가 없으면 null */
  differenceText: string | null;
  /** 값을 받지 못한 줄(흐리게 보인다) */
  isMissing: boolean;
}

export interface DuelFacility {
  code: string;
  label: string;
  /** 「90m」, 반경 밖이면 「1km 밖」 */
  distanceText: string;
  /** 상대보다 가까우면 굵게 */
  isCloser: boolean;
  /** 거리를 받지 못했으면 흐리게 */
  isMissing: boolean;
}

export interface NearestStation {
  /** 노선 배지. 예: ['5']. 역 이름에 노선이 없으면 빈 배열 */
  lineBadges: string[];
  /** 역 이름. 예: 「김포공항역」 */
  name: string;
  /** 「450m」 */
  distanceText: string;
}

/**
 * 가까운 역(F1 `nearby` SW8 가장 가까운 곳). 역 이름 뒤에 붙은 노선을 배지로 가른다
 * (「김포공항역 5호선」 → 배지 「5」 · 이름 「김포공항역」). 1km 안에 역이 없으면 null이고, 화면은 구·동을 보인다.
 * F1은 역 하나만 주므로 환승역이어도 배지는 그 이름에 든 노선뿐이다(-790 하지 않을 것).
 */
export function findNearestStation(house: HouseLike): NearestStation | null {
  const station = house.complex?.nearby.find((item) => item.code === 'SW8');
  if (!station?.nearestName || station.nearestDistanceM === null) {
    return null;
  }
  const parts = station.nearestName.trim().split(/\s+/);
  const lines: string[] = [];
  while (parts.length > 1 && isLineName(parts[parts.length - 1])) {
    lines.unshift(getLineBadge(parts.pop() ?? ''));
  }
  return {
    lineBadges: lines,
    name: parts.join(' '),
    distanceText: `${Math.round(station.nearestDistanceM)}m`,
  };
}

function isLineName(part: string): boolean {
  return /(호선|선|철도)$/.test(part);
}

/** 배지 글자. 「5호선」 → 「5」, 「경춘선」 → 「경춘」, 「공항철도」 → 「공항」 */
function getLineBadge(line: string): string {
  return line.replace(/(호선|철도|선)$/, '') || line;
}

interface AmountValue {
  text: string;
  /** 하나로 정한 금액(원). 범위·빈 값이면 null이라 차이를 적지 않는다 */
  amount: number | null;
  isMissing: boolean;
}

function getAmountValue(
  exact: number | null | undefined,
  range: MoneyRange | null | undefined,
  hasRow: boolean,
): AmountValue {
  if (exact !== null && exact !== undefined) {
    return { text: formatWon(exact), amount: exact, isMissing: false };
  }
  if (range) {
    return { text: formatWonRange(range), amount: null, isMissing: false };
  }
  // 임대조건 행은 있는데 금액만 없으면 공고문에 글로만 있는 경우다.
  return { text: hasRow ? NOTICE_ONLY_TEXT : NO_VALUE_TEXT, amount: null, isMissing: true };
}

function getDepositValue(house: HouseLike): AmountValue {
  return getAmountValue(house.rent?.deposit, house.rentRange?.deposit, house.rent !== null);
}

function getMonthlyRentValue(house: HouseLike): AmountValue {
  return getAmountValue(house.rent?.monthlyRent, house.rentRange?.monthlyRent, house.rent !== null);
}

/** 전용면적 「29.09㎡ · 9평」. 평은 찜 시트·주택형 탭과 같은 계산(-748 `calculatePyeong`)을 쓴다 */
function getAreaText(areaM2: number): string {
  return `${Math.round(areaM2 * 100) / 100}㎡ · ${calculatePyeong(areaM2)}평`;
}

/** 작을수록 좋은 값의 차이 글자. 내가 더 작을 때만 만든다 */
function getLowerBetterDifference(
  mine: number | null,
  theirs: number | null,
  format: (difference: number) => string,
): string | null {
  return mine !== null && theirs !== null && mine < theirs ? format(theirs - mine) : null;
}

/**
 * 대결 카드 비교 네 줄(보증금 · 월 임대료 · 전용면적 · 직장까지). 상대보다 나은 값 옆에만 차이를 적는다.
 * 금액이 범위이거나 값을 받지 못했으면 차이를 적지 않는다(견줄 수 없어서다).
 * 출퇴근 분은 화면이 A29로 받은 값을 넘긴다. 장소를 저장하지 않았으면 둘 다 null이라 줄만 흐리게 보인다.
 */
export function listDuelRows(
  house: HouseLike,
  rival: HouseLike,
  commuteMinutes: number | null,
  rivalCommuteMinutes: number | null,
): DuelRow[] {
  const deposit = getDepositValue(house);
  const rivalDeposit = getDepositValue(rival);
  const monthlyRent = getMonthlyRentValue(house);
  const rivalMonthlyRent = getMonthlyRentValue(rival);
  const area = house.exclusiveAreaM2;
  const rivalArea = rival.exclusiveAreaM2;

  return [
    {
      label: '보증금',
      value: deposit.text,
      differenceText: getLowerBetterDifference(
        deposit.amount,
        rivalDeposit.amount,
        (difference) => `${formatWon(difference)} 저렴`,
      ),
      isMissing: deposit.isMissing,
    },
    {
      label: '월 임대료',
      value: monthlyRent.text,
      differenceText: getLowerBetterDifference(
        monthlyRent.amount,
        rivalMonthlyRent.amount,
        (difference) => `${formatWon(difference)} 저렴`,
      ),
      isMissing: monthlyRent.isMissing,
    },
    {
      label: '전용면적',
      value: area !== null ? getAreaText(area) : NO_VALUE_TEXT,
      differenceText:
        area !== null && rivalArea !== null && area > rivalArea
          ? `${Math.round((area - rivalArea) * 100) / 100}㎡ 더 넓음`
          : null,
      isMissing: area === null,
    },
    {
      label: '직장까지',
      value: commuteMinutes !== null ? `대중교통 ${formatDuration(commuteMinutes)}` : NO_VALUE_TEXT,
      differenceText: getLowerBetterDifference(
        commuteMinutes,
        rivalCommuteMinutes,
        (difference) => `${formatDuration(difference)} 더 빠름`,
      ),
      isMissing: commuteMinutes === null,
    },
  ];
}

function findNearestDistance(house: HouseLike, code: string): number | null {
  return house.complex?.nearby.find((item) => item.code === code)?.nearestDistanceM ?? null;
}

function createFacility(code: string, house: HouseLike, rival: HouseLike): DuelFacility {
  const mine = findNearestDistance(house, code);
  const theirs = findNearestDistance(rival, code);
  return {
    code,
    label: PLACE_LABELS[code] ?? code,
    distanceText: mine !== null ? `${Math.round(mine)}m` : OUT_OF_RANGE_TEXT,
    isCloser: mine !== null && (theirs === null || mine < theirs),
    isMissing: mine === null,
  };
}

/**
 * 대결 카드 주변 시설 네 칸(버스 · 대형마트 · 병원 + 신청 유형별). 상대보다 가까운 쪽만 굵게 보인다.
 * 신청 유형을 모르면 네 번째는 편의점이다.
 */
export function listDuelFacilities(
  house: HouseLike,
  rival: HouseLike,
  applicantType: ApplicantType | null,
): DuelFacility[] {
  const fourthCode =
    applicantType && FAMILY_APPLICANT_TYPES.includes(applicantType) ? 'PS3' : 'CS2';
  return ['BUS', 'MT1', 'HP8', fourthCode].map((code) => {
    const facility = createFacility(code, house, rival);
    return { ...facility, label: SHORT_PLACE_LABELS[code] ?? facility.label };
  });
}

export interface LifestyleGroup {
  title: string;
  rows: LifestyleRow[];
}

export interface LifestyleRow {
  code: string;
  label: string;
  left: { distanceText: string; isCloser: boolean; isMissing: boolean };
  right: { distanceText: string; isCloser: boolean; isMissing: boolean };
}

/** 생활환경 비교 시트의 묶음·줄 순서(Figma 확정 `2327:24342`) */
const LIFESTYLE_GROUPS: { title: string; codes: string[] }[] = [
  { title: '교통', codes: ['SW8', 'BUS'] },
  { title: '장보기', codes: ['MT1', 'CS2'] },
  { title: '의료', codes: ['HP8', 'PM9'] },
  { title: '아이·교육', codes: ['PS3', 'SC4'] },
  { title: '그 밖의 생활', codes: ['CE7', 'BK9', 'PO3'] },
];

/** 생활환경 모두 비교하기 시트(11가지). 왼쪽·오른쪽은 대결 카드 차례와 같다 */
export function listLifestyleGroups(left: HouseLike, right: HouseLike): LifestyleGroup[] {
  return LIFESTYLE_GROUPS.map((group) => ({
    title: group.title,
    rows: group.codes.map((code) => {
      const leftFacility = createFacility(code, left, right);
      const rightFacility = createFacility(code, right, left);
      return {
        code,
        label: leftFacility.label,
        left: {
          distanceText: leftFacility.distanceText,
          isCloser: leftFacility.isCloser,
          isMissing: leftFacility.isMissing,
        },
        right: {
          distanceText: rightFacility.distanceText,
          isCloser: rightFacility.isCloser,
          isMissing: rightFacility.isMissing,
        },
      };
    }),
  }));
}
