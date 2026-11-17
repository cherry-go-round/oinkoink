// 출퇴근 경로 카드의 문장과 구간 막대 계산(-627). 화면 문장은 FE가 만든다(명세 A29 「화면 표시」).

import type { TossfaceName } from '@/components/Tossface';
import { colors } from '@/theme/colors';

import type { CommuteLeg, MemberPlace, PlaceCandidate } from './types';

/** 경로 카드에서 고를 수 있는 기본 이름. 그 밖은 「직접 입력」으로 쓴다. */
export const DEFAULT_PLACE_LABELS = ['직장', '학교'] as const;

/** 칩 이름 최대 길이(U7 label 1~10자) */
export const PLACE_LABEL_MAX_LENGTH = 10;

const MODE_LABELS: Record<string, string> = {
  WALK: '도보',
  BUS: '버스',
  SUBWAY: '지하철',
  EXPRESSBUS: '고속버스',
  TRAIN: '기차',
  AIRPLANE: '비행기',
  FERRY: '배',
};

/** 장소 시트를 열 때의 처음 값(-637) */
export interface PlaceFormInitialValues {
  /** 고른 기본 이름. 「직접 입력」이면 null */
  presetLabel: string | null;
  /** 「직접 입력」 칸의 글자 */
  customLabel: string;
  /** 고른 위치. 추가할 때는 아직 없다 */
  candidate: PlaceCandidate | null;
}

/**
 * 장소 시트의 처음 값. 추가면 아직 안 쓴 첫 기본 이름, 고치기면 그 장소의 이름과 위치를 채운다.
 * 기본 이름(직장·학교)이 아닌 이름은 「직접 입력」 칸에 넣는다.
 */
export function getInitialPlaceForm(
  usedLabels: string[],
  editingPlace: MemberPlace | null,
): PlaceFormInitialValues {
  if (!editingPlace) {
    const presetLabel = DEFAULT_PLACE_LABELS.find((label) => !usedLabels.includes(label)) ?? null;
    return { presetLabel, customLabel: '', candidate: null };
  }
  const isDefaultLabel = (DEFAULT_PLACE_LABELS as readonly string[]).includes(editingPlace.label);
  return {
    presetLabel: isDefaultLabel ? editingPlace.label : null,
    customLabel: isDefaultLabel ? '' : editingPlace.label,
    candidate: {
      name: editingPlace.name,
      address: editingPlace.address,
      latitude: editingPlace.latitude,
      longitude: editingPlace.longitude,
      category: null,
    },
  };
}

/** 도보 구간 막대 색 */
const WALK_COLOR = '#C5CAD1';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

/**
 * 걸리는 시간 글자(-752). 59분까지 「27분」, 60분부터 「1시간 44분」, 24시간부터 「1일 2시간 5분」.
 * 0인 단위는 뺀다(「2시간」·「1일」·「1일 3시간」). 0분이면 「0분」.
 */
export function formatDuration(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const days = Math.floor(minutes / MINUTES_PER_DAY);
  const hours = Math.floor((minutes % MINUTES_PER_DAY) / MINUTES_PER_HOUR);
  const restMinutes = minutes % MINUTES_PER_HOUR;
  const parts = [
    days > 0 ? `${days}일` : null,
    hours > 0 ? `${hours}시간` : null,
    restMinutes > 0 ? `${restMinutes}분` : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' ') : '0분';
}

/** 「직장까지 27분 걸려요」, 「직장까지 1시간 44분 걸려요」 */
export function getRouteTitle(label: string, totalMinutes: number): string {
  return `${label}까지 ${formatDuration(totalMinutes)} 걸려요`;
}

/** 「요금 1,550원」. 요금을 모르면(null) 줄을 숨기도록 null. */
export function getFareText(fare: number | null): string | null {
  return fare == null ? null : `요금 ${fare.toLocaleString('ko-KR')}원`;
}

/** 「환승 2회 · 도보 14분」 */
export function getRouteSummary(transferCount: number | null, walkMinutes: number | null): string {
  const parts = [
    transferCount == null ? null : transferCount === 0 ? '환승 없음' : `환승 ${transferCount}회`,
    walkMinutes == null ? null : `도보 ${formatDuration(walkMinutes)}`,
  ];
  return parts.filter(Boolean).join(' · ');
}

/** 수단별 경로 타임라인 그림(토스페이스, Figma 제안 E `2184:457`) */
const MODE_TOSSFACE: Record<string, TossfaceName> = {
  WALK: 'walk',
  SUBWAY: 'station',
  BUS: 'bus',
  TRAIN: 'train',
  EXPRESSBUS: 'side-bus',
  FERRY: 'ferry',
  AIRPLANE: 'airplane',
};

/** 수단 그림 이름. 모르는 수단이면 null(그림 자리만 비운다) */
export function getModeTossface(mode: string): TossfaceName | null {
  return MODE_TOSSFACE[mode] ?? null;
}

/** 수단 이름. 모르는 값이면 「이동」 */
export function getModeLabel(mode: string): string {
  return MODE_LABELS[mode] ?? '이동';
}

/**
 * 노선 배지 글자. 「간선:472」 → 「472」, 「수도권2호선」 → 「2호선」, 「수도권9호선(급행)」 → 「9호선(급행)」.
 * 노선이 없으면(도보) null.
 */
export function getRouteBadge(routeName: string | null): string | null {
  if (!routeName) {
    return null;
  }
  const afterType = routeName.includes(':')
    ? routeName.slice(routeName.indexOf(':') + 1)
    : routeName;
  return afterType.replace(/^수도권/, '').trim() || routeName;
}

/** 구간 막대·배지 색. 도보는 회색, 노선 색이 없으면 남색 */
export function getLegColor(leg: CommuteLeg): string {
  if (leg.mode === 'WALK') {
    return WALK_COLOR;
  }
  return leg.routeColor && /^[0-9A-Fa-f]{6}$/.test(leg.routeColor)
    ? `#${leg.routeColor}`
    : colors.textAccent;
}

/** 구간 막대 칸의 비율. 0분 구간도 보이게 1분으로 센다 */
export function getLegWeight(leg: CommuteLeg): number {
  return Math.max(leg.minutes, 1);
}

/** 구간 막대 칸 안 시간 글자(Caption/11 Medium)의 폭 어림값(px). 숫자 7·한글 11·빈칸 3에 좌우 여유 8을 더한다 */
export function getSegmentLabelWidth(label: string): number {
  let width = 8;
  for (const char of label) {
    width += /\d/.test(char) ? 7 : char === ' ' ? 3 : 11;
  }
  return width;
}

/**
 * 구간 막대 칸에 시간 글자를 넣을지. 칸 폭은 시간에 비례해 경로가 길면 좁아지므로, 글자가 다 들어갈 때만 넣고
 * 아니면 색만 둔다(「1…」로 잘리지 않게, -788). 폭을 아직 모르면(0) 넣지 않는다
 */
export function canShowSegmentLabel(label: string, segmentWidth: number): boolean {
  return segmentWidth >= getSegmentLabelWidth(label);
}
