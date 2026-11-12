// 접수일 줄·배지 계산. 서버는 `asOf`(기준 시각)와 `receipt`만 주고, D-day와 배지 종류는 FE가 정한다(A11).

import { getDayDiff, type DateKey } from '@/utils/date';
import { getProvinceLabel } from '@/utils/region/regionData';

import type { NoticeBadge, NoticeListItem, NoticeReceipt, ReceiptDateTime } from './types';

/** '2026-10-28T09:30:00+09:00' → '2026-10-28'. 서버가 KST로 주므로 앞 10자리가 그날이다. */
export function getAsOfDate(asOf: string): DateKey {
  return asOf.slice(0, 10);
}

function formatDate(value: ReceiptDateTime): string {
  return value.date.replaceAll('-', '.');
}

/**
 * 접수일 줄. 일정이 확정되지 않았으면 날짜를 만들지 않고 문구만 보여 준다.
 * 날짜 앞말은 상세·공유가 「접수일」, 공고 카드가 「접수」다(Figma 11/12 카드).
 */
export function getReceiptLine(
  receipt: NoticeReceipt,
  datePrefix: '접수일' | '접수' = '접수일',
): string {
  switch (receipt.dateStatus) {
    case null:
      return '일정 확인 필요';
    case 'TBD':
      return '접수일 추후 공지';
    case 'INDIVIDUAL_NOTICE':
      return '접수일 개별 안내';
    case 'FIXED':
      break;
  }
  if (receipt.rounds.length > 0) {
    // 순위·유형별 접수 행이 여러 개면 카드에는 한 줄로 줄이고 상세에서 본다.
    return '유형별 접수일 상이';
  }
  if (receipt.rolling) {
    return receipt.end ? `수시 접수 · ${formatDate(receipt.end)}까지` : '수시 접수';
  }
  const { start, end } = receipt;
  if (start && end) {
    return `${datePrefix} ${formatDate(start)} ~ ${formatDate(end)}`;
  }
  if (start) {
    return `${datePrefix} ${formatDate(start)} ~`;
  }
  if (end) {
    return `${datePrefix} ~ ${formatDate(end)}`;
  }
  return '일정 확인 필요';
}

/** 접수 상태에 따른 D-day 배지. 날짜가 확정이 아니거나 없으면 만들지 않는다. 공고 상세 상단 요약(A14)도 쓴다. */
export function getReceiptBadge(receipt: NoticeReceipt, today: DateKey): NoticeBadge | null {
  if (receipt.dateStatus !== 'FIXED') {
    return null;
  }
  if (receipt.status === 'UPCOMING' && receipt.start) {
    const days = getDayDiff(today, receipt.start.date);
    if (days === 1) {
      return { kind: 'receiptStartsTomorrow' };
    }
    return days >= 2 ? { kind: 'receiptStartsIn', days } : null;
  }
  if (receipt.status === 'OPEN' && receipt.end) {
    const days = getDayDiff(today, receipt.end.date);
    if (days === 0) {
      return { kind: 'closesToday', time: receipt.end.time ?? null };
    }
    return days > 0 ? { kind: 'closesIn', days } : null;
  }
  return null;
}

/** 카드 윗줄 색. urgent 빨강 · normal 남색 · muted 회색 */
export type NoticeTopLineTone = 'urgent' | 'normal' | 'muted';

/** 마감 D-n을 빨갛게 바꾸는 기준. D-2부터 강조한다(10/28 결정, 11/12 카드도 같음). */
const CLOSING_SOON_DAYS = 2;

/**
 * 공고 카드 윗줄(Figma 공고 목록 11/12). 취소 → 마감 → 오늘·D-n 마감 → 접수 시작 순으로 하나만 고른다.
 * 날짜가 확정되지 않은 접수 전 공고는 「접수 예정」, 마감일이 없는 접수 중 공고(수시 등)는 「접수 중」이다.
 */
export function getNoticeTopLine(
  notice: Pick<NoticeListItem, 'canceled' | 'receipt'>,
  today: DateKey,
): { text: string; tone: NoticeTopLineTone } {
  if (notice.canceled) {
    return { text: '공고 취소', tone: 'urgent' };
  }
  if (notice.receipt.status === 'CLOSED') {
    return { text: '접수 마감', tone: 'muted' };
  }
  const badge = getReceiptBadge(notice.receipt, today);
  switch (badge?.kind) {
    case 'closesToday':
      return { text: badge.time ? `오늘 ${badge.time} 마감` : '오늘 마감', tone: 'urgent' };
    case 'closesIn':
      return {
        text: `마감 D-${badge.days}`,
        tone: badge.days <= CLOSING_SOON_DAYS ? 'urgent' : 'normal',
      };
    case 'receiptStartsTomorrow':
      return { text: '내일 접수 시작!', tone: 'normal' };
    case 'receiptStartsIn':
      return { text: `접수 시작 D-${badge.days}`, tone: 'normal' };
    case undefined:
      return notice.receipt.status === 'UPCOMING'
        ? { text: '접수 예정', tone: 'muted' }
        : { text: '접수 중', tone: 'normal' };
  }
}

/** 카드 지역 줄. 예: '서울 강서구 외 2곳', '전국'. 지역을 확인하지 못했으면 null */
export function getRegionLine(notice: Pick<NoticeListItem, 'region'>): string | null {
  const { region } = notice;
  if (!region) {
    return null;
  }
  if (region.nationwide) {
    return '전국';
  }
  if (!region.first) {
    return null;
  }
  const province = getProvinceLabel(region.first.province);
  const firstLabel = region.first.district ? `${province} ${region.first.district}` : province;
  return region.otherCount > 0 ? `${firstLabel} 외 ${region.otherCount}곳` : firstLabel;
}
