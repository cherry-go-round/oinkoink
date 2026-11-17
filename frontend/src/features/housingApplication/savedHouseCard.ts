// 신청 관리 「신청 전」 카드 글자(Figma 08 세 탭 확정 `2478:2854`, -795).
// F6에는 단지명·금액·접수 상태·신청 주소가 없어 카드가 F1(찜 목록)과 A14(공고 요약)를 따로 받는다(-795 결정 2).

import type { HouseLike, SavedHouseItem } from '@/features/houseLike/types';
import {
  getSavedHouseNextStep,
  type SavedHouseNextKind,
} from '@/features/houseLike/savedHouseSheet';
import { getSavedHouseDeadlineText } from '@/features/houseLike/worldCup';
import {
  getNoticeTopLine,
  getReceiptLine,
  type NoticeTopLineTone,
} from '@/features/notice/receipt';
import type { NoticeReceipt } from '@/features/notice/types';
import { formatWon, formatWonRange } from '@/features/noticeDetail/labels';
import type { DateKey } from '@/utils/date';

/** 주택 줄. 찜 목록에서 그 주택을 찾으면 「방화스카이포레 · 36A」, 못 찾으면 「주택형 36A」 */
export function getSavedHouseName(like: HouseLike | null, houseType: string): string {
  return like ? `${like.name} · ${houseType}` : `주택형 ${houseType}`;
}

/** 금액 줄. 「보증금 2,450만 원 · 월 임대료 12만 원」. 정해진 금액도 범위도 없으면 null(줄을 숨긴다) */
export function getSavedHouseRentText(like: HouseLike | null): string | null {
  if (!like) {
    return null;
  }
  const deposit =
    like.rent?.deposit != null
      ? formatWon(like.rent.deposit)
      : like.rentRange?.deposit
        ? formatWonRange(like.rentRange.deposit)
        : null;
  const monthlyRent =
    like.rent?.monthlyRent != null
      ? formatWon(like.rent.monthlyRent)
      : like.rentRange?.monthlyRent
        ? formatWonRange(like.rentRange.monthlyRent)
        : null;
  const parts = [
    deposit !== null ? `보증금 ${deposit}` : null,
    monthlyRent !== null ? `월 임대료 ${monthlyRent}` : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export interface SavedHouseReceiptLine {
  /** 「접수 2026.11.20~2026.11.24」. 공고 요약을 아직 못 받았으면 null */
  period: string | null;
  /** 「접수 시작 D-6」·「오늘 17:00 마감」·「접수 마감」 */
  status: string;
  tone: NoticeTopLineTone;
}

/**
 * 접수 줄. 기간은 A14 접수 일정, 뒤쪽 굵은 글자는 공고 카드 윗줄과 같은 규칙(접수 시작 D-n · 오늘 마감 · 마감 D-n · 접수 마감)이다.
 * 공고 요약을 받기 전이거나 실패하면 F6 마감 일정으로 「접수 마감 D-12」만 보인다.
 */
export function getSavedHouseReceiptLine(
  item: SavedHouseItem,
  asOf: string,
  receipt: NoticeReceipt | null,
  today: DateKey,
): SavedHouseReceiptLine {
  if (!receipt) {
    const status = getSavedHouseDeadlineText(item, asOf);
    return { period: null, status, tone: status === '접수 마감' ? 'muted' : 'normal' };
  }
  const topLine = getNoticeTopLine({ canceled: false, receipt }, today);
  // 카드는 폭이 좁아 물결표 앞뒤 칸을 붙인다(Figma 「접수 2026.11.20~2026.11.24」)
  const period = getReceiptLine(receipt, '접수').replace(' ~ ', '~');
  return { period, status: topLine.text, tone: topLine.tone };
}

export interface SavedHouseMainAction {
  kind: SavedHouseNextKind;
  label: string;
  variant: 'dark' | 'light';
}

/**
 * 접수 상태별 주요 버튼. 접수 전 「공고 일정 보기」(밝은 버튼), 접수 중 「신청하러 가기」, 마감 「신청 기록 남기기」.
 * 접수 중인데 신청 주소가 없거나 공고 요약을 아직 못 받았으면 버튼을 두지 않는다.
 */
export function getSavedHouseMainAction(
  receipt: NoticeReceipt | null,
  hasApplyUrl: boolean,
): SavedHouseMainAction | null {
  if (!receipt) {
    return null;
  }
  const step = getSavedHouseNextStep(receipt, hasApplyUrl);
  switch (step?.kind) {
    case 'SCHEDULE':
      return { kind: 'SCHEDULE', label: '공고 일정 보기', variant: 'light' };
    case 'APPLY':
      return { kind: 'APPLY', label: '신청하러 가기', variant: 'dark' };
    case 'RECORD':
      return { kind: 'RECORD', label: '신청 기록 남기기', variant: 'dark' };
    default:
      return null;
  }
}
