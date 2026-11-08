// 진행 중 카드의 「다음 할 일」. 명세 B2의 「다음 일정 없음이면 FE가 statusFlow·status로 안내 문구를 만든다」에 따라
// 할 일 이름은 FE가 정하고, 기한은 B2 `nextSchedule`로 만든다. Figma 07 신청 카드(`982:1776`) 기준.

import { formatMonthDotDayWeekday, getDayDiff, type DateKey } from '@/utils/date';
import type { HousingApplicationStatus } from '@/utils/statusFlow';

import type { HousingApplicationListItemResponse, NextAction } from './types';

/** 상태별 할 일 이름. 계약 완료는 할 일이 없다. */
const NEXT_ACTION_TITLES: Record<HousingApplicationStatus, string | null> = {
  SUBMITTED: '결과 발표 기다리기',
  DOCUMENT_TARGET: '서류 제출하기',
  SELECTED: '계약 준비하기',
  RESERVE: '순번 연락 기다리기',
  HOUSING_SELECTED: '지원 가능한 주택 찾기',
  CONTRACTED: null,
  UNKNOWN: '진행 단계 알려 주기',
};

/** 일정이 없어도 기관이 따로 연락하는 단계. 기한 줄에 「기한 · 별도 안내」를 보인다. */
const SEPARATE_NOTICE_STATUSES: HousingApplicationStatus[] = [
  'SELECTED',
  'RESERVE',
  'HOUSING_SELECTED',
];

type NextSchedule = NonNullable<HousingApplicationListItemResponse['nextSchedule']>;

/** 기한 줄. 확정 날짜는 '10.30 (금) 마감', 미정은 '당첨자 발표 · 추후 공지'처럼 원문 이름을 붙인다. */
export function getDueText(schedule: NextSchedule): string {
  if (schedule.dateStatus === 'TBD') {
    return `${schedule.sourceLabel} · 추후 공지`;
  }
  if (schedule.dateStatus === 'INDIVIDUAL_NOTICE') {
    return `${schedule.sourceLabel} · 개별 안내`;
  }
  const date = schedule.date ? formatMonthDotDayWeekday(schedule.date) : '';
  return schedule.point === 'END' ? `${date} 마감` : `${date} ${schedule.sourceLabel}`;
}

/** 확정 날짜까지 남은 날. 오늘이면 0, 지났거나 날짜가 없으면 null. */
export function getDaysLeft(schedule: NextSchedule, today: DateKey): number | null {
  if (schedule.dateStatus !== 'FIXED' || schedule.date === null) {
    return null;
  }
  const daysLeft = getDayDiff(today, schedule.date);
  return daysLeft >= 0 ? daysLeft : null;
}

/** 진행 중 카드의 다음 할 일. 종료 기록·계약 완료는 null. */
export function getNextAction(
  item: HousingApplicationListItemResponse,
  today: DateKey,
): NextAction | null {
  const title = NEXT_ACTION_TITLES[item.status];
  if (item.completed || title === null) {
    return null;
  }
  const schedule = item.nextSchedule;
  let dueText: string | null = null;
  if (schedule) {
    dueText = getDueText(schedule);
  } else if (SEPARATE_NOTICE_STATUSES.includes(item.status)) {
    dueText = '기한 · 별도 안내';
  }
  return {
    title,
    dueText,
    daysLeft: schedule ? getDaysLeft(schedule, today) : null,
    documents: item.status === 'DOCUMENT_TARGET' ? (item.documentProgress ?? null) : null,
  };
}
