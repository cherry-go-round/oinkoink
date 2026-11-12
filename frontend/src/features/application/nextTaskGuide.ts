// 신청 상세 07-6 「다음 할 일」 카드 문장. B17은 안내 코드(`guide`)와 값만 내리고 문장은 FE가 만든다(명세 B17).
// 문구는 Figma 07 상세(`985:1826`·`985:1883`·`985:1931`·`985:1975`·`985:2020`) 기준.

import { formatMonthDotDay, getDayDiff, type DateKey } from '@/utils/date';

import type { NextSchedule, NextTaskGuideCode } from './types';

export interface GuideCopy {
  heading: string;
  /** 제목 아래 한 줄 안내. 없으면 null */
  description: string | null;
}

/**
 * 안내 코드 → 카드 제목·안내. 계약 완료·종료는 카드가 없어 null.
 * `isSubmitted`는 B3에 REVIEW 제출 기록이 있는지. 서류 제출 뒤 결과 발표 대기면 제목이 달라진다.
 */
export function getGuideCopy(guide: NextTaskGuideCode, isSubmitted: boolean): GuideCopy | null {
  switch (guide) {
    case 'SUBMIT_DOCUMENTS':
      return { heading: '다음 할 일 · 서류 제출', description: null };
    case 'WAIT_RESULT_ANNOUNCE':
      return isSubmitted
        ? { heading: '서류 제출 완료 · 결과 발표 대기', description: null }
        : { heading: '다음 할 일 · 결과 발표 기다리기', description: null };
    case 'WAIT_DOC_TARGET_ANNOUNCE':
      return { heading: '다음 할 일 · 서류제출 대상자 발표 기다리기', description: null };
    case 'SELECT_HOUSE_AND_CONTRACT':
      return { heading: '다음 할 일 · 주택 선택·계약 안내', description: null };
    case 'WAIT_RESERVE_TURN':
      return {
        heading: '다음 할 일 · 주택 선택·계약 안내',
        description: '순번이 돌아오면 기관에서 연락해요. 예비 순번은 앱에서 받지 않아요.',
      };
    case 'SEARCH_HOUSE':
      return {
        heading: '다음 할 일',
        description: '할 일을 마쳐도 진행 단계는 그대로예요. 계약하면 진행 단계를 바꿔 주세요.',
      };
    case 'REGISTER_STATUS':
      return {
        heading: '상태를 등록하면 맞는 할 일과 서류를 보여드려요',
        description: '이 공고 절차에 있는 상태만 골라요. 잘못 고르면 다시 바꾸면 돼요.',
      };
    case 'CONTRACTED':
    case 'CLOSED':
      return null;
  }
}

/**
 * 기한 줄. 마감이면 '마감 10.30 (D-7)', 발표처럼 하루 일정이면 '결과 발표 예정 12.14',
 * 날짜가 없으면 '계약 · 추후 공지'·'서류제출 대상자 발표 · 개별 안내'.
 */
export function getDueLine(due: NextSchedule, today: DateKey): string {
  if (due.dateStatus === 'TBD' || due.date === null) {
    return `${due.sourceLabel} · ${due.dateStatus === 'INDIVIDUAL_NOTICE' ? '개별 안내' : '추후 공지'}`;
  }
  if (due.dateStatus === 'INDIVIDUAL_NOTICE') {
    return `${due.sourceLabel} · 개별 안내`;
  }
  const date = formatMonthDotDay(due.date);
  if (due.point !== 'END') {
    return `${due.sourceLabel} 예정 ${date}`;
  }
  const daysLeft = getDayDiff(today, due.date);
  if (daysLeft < 0) {
    return `마감 ${date}`;
  }
  return `마감 ${date} (${daysLeft === 0 ? 'D-day' : `D-${daysLeft}`})`;
}
