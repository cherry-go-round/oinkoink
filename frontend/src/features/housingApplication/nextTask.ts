// 진행 중 카드의 「다음 할 일」. 명세 B2의 「다음 일정 없음이면 FE가 statusFlow·status로 안내 문구를 만든다」에 따라
// 할 일 이름은 FE가 정하고, 기한은 B2 `nextSchedule`로 만든다. Figma 07 신청 카드(`982:1776`) 기준.

import { formatMonthDotDayWeekday, getDayDiff, type DateKey } from '@/utils/date';
import type { HousingApplicationStatus } from '@/utils/statusFlow';

import type { HousingApplicationListItemResponse, ApplicationCardNextTask } from './types';

/** 상태별 할 일 이름. 신청 상세 다음 할 일 카드와 같은 말을 쓴다(11/15 문구 통일). 계약 완료는 할 일이 없다. */
const NEXT_TASK_TITLES: Record<HousingApplicationStatus, string | null> = {
  SUBMITTED: '결과 발표 기다리기',
  DOCUMENT_TARGET: '서류 제출하기',
  SELECTED: '계약 준비하기',
  RESERVE: '입주 순번 기다리기',
  HOUSING_SELECTED: '입주할 주택 찾기',
  CONTRACTED: null,
  UNKNOWN: '진행 단계 알려 주기',
};

/** 일정이 없어도 기관이 따로 연락하는 단계의 기한 줄. */
const NO_SCHEDULE_DUE_TEXTS: Partial<Record<HousingApplicationStatus, string>> = {
  SELECTED: '계약 일정 · 별도 안내',
  HOUSING_SELECTED: '기한 미정 · 개별 안내',
};

type NextSchedule = NonNullable<HousingApplicationListItemResponse['nextSchedule']>;

/** 기한 줄. 확정 날짜는 '10.30 (금) 마감', 미정은 '당첨자 발표 · 일정 미정'처럼 원문 이름을 붙인다. */
export function getDueText(schedule: NextSchedule): string {
  if (schedule.dateStatus === 'TBD') {
    return `${schedule.sourceLabel} · 일정 미정`;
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
export function getNextTask(
  item: HousingApplicationListItemResponse,
  today: DateKey,
): ApplicationCardNextTask | null {
  const title = NEXT_TASK_TITLES[item.status];
  if (item.completed || title === null) {
    return null;
  }
  // 예비입주자는 순번이 돌아와야 다음 일정이 생겨, 공고 일정 대신 「순번에 따라 개별 안내」로 쓴다(11/15).
  if (item.status === 'RESERVE') {
    return { title, dueText: '순번에 따라 개별 안내', daysLeft: null };
  }
  const schedule = item.nextSchedule;
  let dueText: string | null = null;
  if (schedule) {
    dueText = getDueText(schedule);
  } else {
    dueText = NO_SCHEDULE_DUE_TEXTS[item.status] ?? null;
  }
  return {
    title,
    dueText,
    daysLeft: schedule ? getDaysLeft(schedule, today) : null,
  };
}
