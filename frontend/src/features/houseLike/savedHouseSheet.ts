// 04-3 정하기 완료 시트의 접수 상태별 문구(Figma 05-2 확정 `2368:5446`·`2399:2`·`2399:65`, 11/14).
// 시트는 「신청할 주택으로 정했어요」 한 벌이고, 「다음에 할 일」 첫 줄만 접수 상태에 따라 달라진다.

import type { NoticeReceipt } from '@/features/notice/types';
import { getAsOfDate, getDayDiff } from '@/utils/date';

import type { SavedHouseItem } from './types';
import { getSavedHouseDeadlineText } from './worldCup';

/** 「다음에 할 일」 한 줄 */
export interface SavedHouseNextAction {
  title: string;
  caption: string;
  /** 앱 밖(공급기관 페이지)으로 나가면 true → ↗. 앱 안에서 옮기면 false → › */
  isExternal: boolean;
}

/** 첫 줄이 무엇을 하는 줄인지. 화면이 이 값으로 이동을 고른다 */
export type SavedHouseNextKind = 'APPLY' | 'SCHEDULE' | 'RECORD';

export interface SavedHouseNextStep extends SavedHouseNextAction {
  kind: SavedHouseNextKind;
}

/**
 * 접수 상태별 첫 줄. 접수 중인데 공급기관 주소(A14 `applyUrl`)가 없으면 열 곳이 없어 첫 줄을 두지 않는다.
 * 접수 전은 일정을, 마감은 기록 남기기를 권한다(11/14 확정).
 */
export function getSavedHouseNextStep(
  receipt: NoticeReceipt | null,
  hasApplyUrl: boolean,
): SavedHouseNextStep | null {
  if (receipt?.status === 'UPCOMING') {
    return {
      kind: 'SCHEDULE',
      title: '접수 일정 보기',
      caption: '언제 접수가 시작되는지 확인해 보세요',
      isExternal: false,
    };
  }
  if (receipt?.status === 'CLOSED') {
    return {
      kind: 'RECORD',
      title: '신청 기록 남기기',
      caption: '이미 신청했다면 다음 일정을 관리해요',
      isExternal: false,
    };
  }
  if (!hasApplyUrl) {
    return null;
  }
  return {
    kind: 'APPLY',
    title: '신청하러 가기',
    caption: '공급기관 페이지에서 신청해요',
    isExternal: true,
  };
}

/** 둘째 줄. 접수 상태와 상관없이 같다 */
export const SAVED_HOUSE_MANAGE_ACTION: SavedHouseNextAction = {
  title: '신청 관리에서 보기',
  caption: '신청할 주택과 접수 일정을 한곳에서 확인해요',
  isExternal: false,
};

/**
 * 요약 셋째 줄. 접수 전이면 시작일로 「접수 시작 D-8」, 그 밖에는 마감 글자를 쓴다.
 * F6 항목을 아직 받지 못했으면 null이라 줄을 두지 않는다.
 */
export function getSavedHouseReceiptText(
  item: SavedHouseItem | null,
  asOf: string | null,
  receipt: NoticeReceipt | null,
): string | null {
  if (receipt?.status === 'UPCOMING') {
    const startsIn = getStartDaysLeft(receipt, asOf);
    if (startsIn === null) {
      return '접수 전';
    }
    return startsIn === 0 ? '접수 시작 D-day' : `접수 시작 D-${startsIn}`;
  }
  if (!item || !asOf) {
    return null;
  }
  return getSavedHouseDeadlineText(item, asOf);
}

function getStartDaysLeft(receipt: NoticeReceipt, asOf: string | null): number | null {
  const date = receipt.start?.date ?? null;
  if (!date || !asOf) {
    return null;
  }
  const days = getDayDiff(getAsOfDate(asOf), date);
  return days < 0 ? null : days;
}
