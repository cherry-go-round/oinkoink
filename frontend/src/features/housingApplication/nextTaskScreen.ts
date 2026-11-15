// 할 일 화면(B17)의 모양을 정하는 순수 함수들(S15P31A303-804).
// Figma 08 「APP-02 신청 관리 세 탭 · 누르면 가는 화면」 `2648:4368` 등.
// 상태 7가지 가운데 「그 화면에서만 할 수 있는 일」이 있는 셋만 화면을 연다(11/16 결정).

import { formatMonthDotDayWeekday, getDayDiff, type DateKey } from '@/utils/date';
import type { HousingApplicationStatus } from '@/utils/statusFlow';

import type { NextSchedule, NextTask, NextTaskGuideCode } from './types';

/**
 * 진행 중 카드의 「다음 할 일」 상자를 눌러 할 일 화면을 여는 상태.
 * 기다리기 셋(신청 완료·서류 낸 뒤·예비)은 화면에서 할 수 있는 일이 상태 바꾸기뿐이라 넘어가지 않고,
 * 상태 모름은 지금처럼 진행 단계 수정 팝오버를 연다.
 */
const OPENABLE_STATUSES: ReadonlySet<HousingApplicationStatus> = new Set([
  'DOCUMENT_TARGET', // 서류 제출하기
  'SELECTED', // 당첨 → 동호 선택·계약
  'HOUSING_SELECTED', // 물색형 → 입주할 주택 찾기
]);

export function isNextTaskOpenable(status: HousingApplicationStatus): boolean {
  return OPENABLE_STATUSES.has(status);
}

/** 강조 상자 오른쪽 칩. 마감은 빨간 글자, 그 밖은 회색 칩이다. */
export interface NowTaskChip {
  label: string;
  tone: 'deadline' | 'muted';
}

/**
 * 강조 상자 오른쪽 칩. 마감이면 「마감 D-7」·「마감 D-day」,
 * 마감이 지났으면 날짜만, 날짜가 없으면 「일정 미정」·「개별 안내」다.
 */
export function getNowTaskChip(due: NextSchedule | null, today: DateKey): NowTaskChip | null {
  if (due === null) {
    return null;
  }
  if (due.dateStatus === 'INDIVIDUAL_NOTICE') {
    return { label: '개별 안내', tone: 'muted' };
  }
  if (due.dateStatus === 'TBD' || due.date === null) {
    return { label: '일정 미정', tone: 'muted' };
  }
  const date = formatMonthDotDayWeekday(due.date);
  if (due.point !== 'END') {
    return { label: date, tone: 'muted' };
  }
  const daysLeft = getDayDiff(today, due.date);
  if (daysLeft < 0) {
    return { label: `마감 ${date}`, tone: 'muted' };
  }
  return { label: daysLeft === 0 ? '마감 D-day' : `마감 D-${daysLeft}`, tone: 'deadline' };
}

/**
 * 강조 상자 제목 아래 기한 줄. 「10.30 (금) 16:00 마감」처럼 날짜와 시각만 쓴다.
 * 남은 날은 오른쪽 칩이 보여 주므로 여기에 D-n을 또 적지 않는다(신청 상세 카드와 다른 점).
 * 날짜가 없으면 칩이 「개별 안내」·「일정 미정」을 그대로 보여 줘서 줄을 숨긴다.
 */
export function getNowTaskDueText(due: NextSchedule | null): string | null {
  if (due === null || due.dateStatus !== 'FIXED' || due.date === null) {
    return null;
  }
  const date = formatMonthDotDayWeekday(due.date);
  const dateTime = due.time ? `${date} ${due.time}` : date;
  return due.point === 'END' ? `${dateTime} 마감` : `${dateTime} ${due.sourceLabel}`;
}

/**
 * 강조 상자 안에 지금 할 일을 여러 줄로 보이는 안내(시안 C 당첨·E 물색형).
 * 한 상태에서 할 일이 여러 개라 상자가 그걸 다 담고, 그래서 이후 할 일 타임라인을 따로 두지 않는다.
 */
const MULTI_STEP_GUIDES: ReadonlySet<NextTaskGuideCode> = new Set([
  'SELECT_HOUSE_AND_CONTRACT',
  'SEARCH_HOUSE',
]);

export function showsTaskSteps(guide: NextTaskGuideCode): boolean {
  return MULTI_STEP_GUIDES.has(guide);
}

/** 이후 할 일 타임라인을 그리는지. 상자가 할 일을 다 담는 안내는 그리지 않는다. */
export function showsUpcomingList(guide: NextTaskGuideCode): boolean {
  return !MULTI_STEP_GUIDES.has(guide);
}

/** 할 일 화면 상자 아래 안내. 신청 상세 카드와 문장이 달라 여기 따로 둔다(시안 C). */
const SCREEN_NOTES: Partial<Record<NextTaskGuideCode, string>> = {
  SELECT_HOUSE_AND_CONTRACT: '계약하면 진행 단계를 「계약 완료」로 바꿔 주세요.',
  SEARCH_HOUSE: '할 일을 마쳐도 진행 단계는 그대로예요. 계약하면 진행 단계를 바꿔 주세요.',
};

export function getNowTaskNote(guide: NextTaskGuideCode): string | null {
  return SCREEN_NOTES[guide] ?? null;
}

/** 할 일 한 건의 기한. 공고 행동의 due는 일정 이름이 없어 날짜·시각만 쓴다. */
function getTaskDueText(due: NextTask['due']): string | null {
  if (due === null || due.dateStatus !== 'FIXED' || due.date === null) {
    return null;
  }
  const date = formatMonthDotDayWeekday(due.date);
  const dateTime = due.time ? `${date} ${due.time}` : date;
  return due.point === 'END' ? `${dateTime} 마감` : dateTime;
}

/** 상자 안 할 일 줄 아래 글자. 기한과 방법을 잇고, 검증하지 못한 행동은 원문을 보라고 안내한다. */
export function getTaskStepText(task: NextTask): string | null {
  if (!task.verified) {
    return '공고 원문에서 확인';
  }
  return (
    [getTaskDueText(task.due), task.methodText]
      .filter((part): part is string => !!part)
      .join(' · ') || null
  );
}

/** 「이후 할 일」 줄. 지금 할 일을 뺀 나머지 공고 행동이다. */
export function getUpcomingTasks(tasks: readonly NextTask[]): NextTask[] {
  return tasks.filter((task) => !task.current);
}

/**
 * 「이후 할 일」 줄 아래 작은 글자. 검증하지 못한 공고 행동은 null이고,
 * 그 자리에 컴포넌트가 「공고 원문에서 확인 · 공고 원문 보기 ›」를 그린다.
 */
export function getUpcomingTaskDueText(task: NextTask): string | null {
  if (!task.verified) {
    return null;
  }
  if (task.due === null) {
    return '추후 공지';
  }
  if (task.due.dateStatus === 'INDIVIDUAL_NOTICE') {
    return '개별 안내';
  }
  if (task.due.dateStatus === 'TBD' || task.due.date === null) {
    return '추후 공지';
  }
  return `${formatMonthDotDayWeekday(task.due.date)} 예정`;
}
