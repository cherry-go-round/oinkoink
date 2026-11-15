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
      return { heading: '서류 제출하기', description: null };
    case 'WAIT_RESULT_ANNOUNCE':
      // 서류를 낸 뒤에도 제목은 지금 할 일만 쓴다. 제출했는지는 「제출 기록 취소」와 서류 줄의 「확인만 가능」이 보여 준다.
      return { heading: '결과 발표 기다리기', description: null };
    case 'WAIT_DOC_TARGET_ANNOUNCE':
      return { heading: '서류 제출 대상자 발표 기다리기', description: null };
    case 'SELECT_HOUSE_AND_CONTRACT':
      return { heading: '계약 준비하기', description: null };
    case 'WAIT_RESERVE_TURN':
      return { heading: '입주 순번 기다리기', description: '순번이 되면 기관에서 개별 안내해요.' };
    case 'SEARCH_HOUSE':
      return {
        heading: '입주할 주택 찾기',
        description: '주택을 정하고 계약하면 진행 단계를 수정해 주세요.',
      };
    case 'REGISTER_STATUS':
      return {
        heading: '진행 단계 알려 주기',
        description: '현재 진행 단계를 골라 주세요. 나중에 다시 수정할 수 있어요.',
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
    return `${due.sourceLabel} · ${due.dateStatus === 'INDIVIDUAL_NOTICE' ? '개별 안내' : '일정 미정'}`;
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
