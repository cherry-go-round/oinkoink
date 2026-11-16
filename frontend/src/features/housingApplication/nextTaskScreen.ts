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

/** 칩·기한 줄이 보는 기한. B17 `due`와 공고 행동 `tasks[].due`가 같은 모양이다(일정 이름만 다르다). */
type DueLike = Pick<NextSchedule, 'dateStatus' | 'point' | 'date' | 'time'>;

/**
 * 강조 상자 오른쪽 칩. 마감이면 「마감 D-7」·「마감 D-day」,
 * 마감이 지났으면 날짜만, 날짜가 없으면 「일정 미정」·「개별 안내」다.
 */
export function getNowTaskChip(due: DueLike | null, today: DateKey): NowTaskChip | null {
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

/** 할 일 한 건의 기한. 공고 행동의 due는 일정 이름이 없어 날짜·시각만 쓴다. */
export function getTaskDueText(due: NextTask['due']): string | null {
  if (due === null || due.dateStatus !== 'FIXED' || due.date === null) {
    return null;
  }
  const date = formatMonthDotDayWeekday(due.date);
  const dateTime = due.time ? `${date} ${due.time}` : date;
  return due.point === 'END' ? `${dateTime} 마감` : dateTime;
}

const METHOD_LABELS: Partial<Record<string, string>> = {
  DOC_SUBMIT: '제출 방법',
  HOUSE_SELECT: '선택 방법',
};

/**
 * 상자의 방법 줄. 마감 줄에 붙이면 원문이 길어 줄이 늘어나서(실서버) 따로 한 줄로 둔다(11/16).
 * 검증하지 못한 행동은 방법을 내리지 않아 null이다.
 */
export function getMethodLine(task: NextTask | undefined): string | null {
  if (!task?.methodText) {
    return null;
  }
  return `${METHOD_LABELS[task.actionKind ?? ''] ?? '방법'} · ${task.methodText}`;
}

/** 확정 날짜가 오늘보다 앞이면 지난 일이다. 날짜가 없으면 아직 남은 일로 본다. */
function isPast(due: NextTask['due'], today: DateKey): boolean {
  return due?.dateStatus === 'FIXED' && due.date !== null && getDayDiff(today, due.date) < 0;
}

/**
 * 「지금 할 일」 상자에 둘 공고 행동 하나(11/16 결정: 상자에는 한 가지만).
 * B17은 당첨이면 동호 선택·계약을, 물색형이면 주택 물색·권리분석·계약을 모두 지금 할 일로 내린다.
 * 당첨은 기한이 안 지난 것 중 가장 앞(12.20이 지나면 계약이 올라온다), 물색형은 주택 물색을 고른다.
 * 그 밖의 안내는 안내 제목 한 줄이라 null이다.
 */
export function pickNowTask(
  guide: NextTaskGuideCode,
  tasks: readonly NextTask[],
  today: DateKey,
): NextTask | null {
  const current = tasks.filter((task) => task.current);
  if (guide === 'SELECT_HOUSE_AND_CONTRACT') {
    return current.find((task) => !isPast(task.due, today)) ?? current[current.length - 1] ?? null;
  }
  if (guide === 'SEARCH_HOUSE') {
    return current.find((task) => task.actionKind === 'HOUSE_SEARCH') ?? current[0] ?? null;
  }
  return null;
}

/** 서류 제출 단계가 이미 지난 안내. 이후 할 일에 서류 제출을 다시 적지 않는다. */
const AFTER_DOCUMENT_GUIDES: ReadonlySet<NextTaskGuideCode> = new Set([
  'SELECT_HOUSE_AND_CONTRACT',
  'WAIT_RESERVE_TURN',
  'SEARCH_HOUSE',
]);

/**
 * 「이후 할 일」 줄. 상자에 둔 할 일 뒤의 지금 할 일과 나머지 공고 행동이다.
 * 끝났거나(`completed`) 기한이 지난 행동, 이미 지난 서류 제출 단계는 뺀다.
 */
export function getUpcomingTasks(
  guide: NextTaskGuideCode,
  tasks: readonly NextTask[],
  nowTask: NextTask | null,
  today: DateKey,
): NextTask[] {
  const current = tasks.filter((task) => task.current);
  const laterCurrent = nowTask === null ? [] : current.slice(current.indexOf(nowTask) + 1);
  const others = tasks.filter(
    (task) =>
      !task.current &&
      task.completed !== true &&
      !isPast(task.due, today) &&
      !(AFTER_DOCUMENT_GUIDES.has(guide) && task.actionKind === 'DOC_SUBMIT'),
  );
  return [...laterCurrent, ...others];
}

/**
 * 「이후 할 일」 줄 아래 작은 글자. 검증하지 못한 공고 행동은 null이고,
 * 그 자리에 컴포넌트가 「공고문에서 확인하기 ›」를 그린다.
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
