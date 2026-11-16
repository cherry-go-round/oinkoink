// 진행 중 카드의 「다음 할 일」. 명세 B2의 「다음 일정 없음이면 FE가 statusFlow·status로 안내 문구를 만든다」에 따라
// 할 일 이름은 FE가 정하고, 기한은 B2 `nextSchedule`로 만든다. Figma 07 신청 카드(`982:1776`) 기준.

import { formatMonthDotDayWeekday, getDayDiff, type DateKey } from '@/utils/date';
import type { HousingApplicationStatus } from '@/utils/statusFlow';

import type {
  ApplicationCardNextTask,
  HousingApplicationListItemResponse,
  NextTaskGuideCode,
} from './types';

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

/**
 * 안내 코드(B2 `nextTaskGuide`, -837)별 할 일 이름. 할 일 화면과 같은 일을 가리키게 한다.
 * 카드 말은 11/16에 정한 그대로 둔다(신청 완료는 둘 다 「결과 발표 기다리기」).
 */
const GUIDE_TITLES: Record<NextTaskGuideCode, string | null> = {
  WAIT_DOC_TARGET_ANNOUNCE: '결과 발표 기다리기',
  WAIT_RESULT_ANNOUNCE: '결과 발표 기다리기',
  SUBMIT_DOCUMENTS: '서류 제출하기',
  SELECT_HOUSE_AND_CONTRACT: '계약 준비하기',
  WAIT_RESERVE_TURN: '입주 순번 기다리기',
  SEARCH_HOUSE: '입주할 주택 찾기',
  REGISTER_STATUS: '진행 단계 알려 주기',
  CONTRACTED: null,
  CLOSED: null,
};

/**
 * B2 `nextSchedule`은 제출 기록을 보지 않는다. 안내 코드가 상태와 다른 일을 가리키면(「제출했어요」 뒤,
 * 당첨 먼저 공고의 당첨 뒤 서류 제출) 그 일정이 다른 일의 날짜일 수 있어 기한을 숨긴다.
 */
function isScheduleForGuide(guide: NextTaskGuideCode | undefined, schedule: NextSchedule): boolean {
  if (guide === 'WAIT_RESULT_ANNOUNCE') {
    return schedule.event !== 'DOC_SUBMIT';
  }
  if (guide === 'SUBMIT_DOCUMENTS') {
    return schedule.event === 'DOC_SUBMIT';
  }
  return true;
}

/** 진행 중 카드의 다음 할 일. 종료 기록·계약 완료는 null. */
export function getNextTask(
  item: HousingApplicationListItemResponse,
  today: DateKey,
): ApplicationCardNextTask | null {
  const guide = item.nextTaskGuide;
  const title = guide ? GUIDE_TITLES[guide] : NEXT_TASK_TITLES[item.status];
  if (item.completed || title === null) {
    return null;
  }
  // 예비입주자는 순번이 돌아와야 다음 일정이 생겨, 공고 일정 대신 「순번에 따라 개별 안내」로 쓴다(11/15).
  if (item.status === 'RESERVE') {
    return { title, dueText: '순번에 따라 개별 안내', daysLeft: null };
  }
  const schedule =
    item.nextSchedule && isScheduleForGuide(guide, item.nextSchedule) ? item.nextSchedule : null;
  let dueText: string | null = null;
  if (schedule) {
    dueText = getDueText(schedule);
  } else if (guide !== 'SUBMIT_DOCUMENTS' && guide !== 'WAIT_RESULT_ANNOUNCE') {
    dueText = NO_SCHEDULE_DUE_TEXTS[item.status] ?? null;
  }
  return {
    title,
    dueText,
    daysLeft: schedule ? getDaysLeft(schedule, today) : null,
  };
}
