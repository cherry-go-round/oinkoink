// 07-5 확인 건 → 화면 문장(Figma 08 `PRE-04·APP 07-5 지난 일정 결과 확인 · 확정 (11/14 새 버전 · 가운데 팝업)`).
// B18은 답 코드만 주고 문장은 FE가 만든다. 모르는 일정·답 코드는 화면에 내지 않는다.

import { getScheduleEventCodeName } from '@/features/noticeDetail/labels';
import { formatMonthDotDayWeekday } from '@/utils/date';

import type { StatusConfirmationItem, StatusConfirmationOption } from './types';

const QUESTION_TITLES: Record<string, string> = {
  DOC_TARGET_ANNOUNCE: '서류 제출 대상자로 선정됐나요?',
  WINNER_ANNOUNCE: '당첨 결과가 어떻게 나왔나요?',
  DOC_SUBMIT: '서류를 제출했나요?',
  CONTRACT: '계약을 마쳤나요?',
};

/** 물색형은 「당첨」이 아니라 「입주대상자 선정」이라 발표 질문을 따로 쓴다. */
const HOUSING_SEARCH_WINNER_TITLE = '선정 결과가 어떻게 나왔나요?';

const ANSWER_LABELS: Record<string, string> = {
  DOCUMENT_TARGET: '선정됐어요',
  SELECTED: '당첨됐어요',
  RESERVE: '예비입주자로 선정됐어요',
  HOUSING_SELECTED: '입주대상자로 선정됐어요',
  NOT_SELECTED: '선정되지 않았어요',
  SUBMITTED_DOCUMENTS: '제출했어요',
  NOT_SUBMITTED: '제출하지 않았어요',
  CONTRACTED: '계약했어요',
  CHANGE_STATUS: '계약하지 않았어요',
};

/** 화면에 내는 저장 방법. 저장하지 않는 답(NONE, 「아직 몰라요」)은 그리지 않는다(11/14 확정). */
const SAVE_METHODS = new Set(['STATUS', 'SUBMISSION', 'STATUS_SHEET']);

const DEADLINE_EVENTS = new Set(['DOC_SUBMIT', 'APPLY']);

/** 화면에 낼 답 버튼 하나. */
export interface ConfirmationAnswer {
  option: StatusConfirmationOption;
  label: string;
}

/** 팝업에 그릴 확인 건 하나. */
export interface ConfirmationQuestion {
  item: StatusConfirmationItem;
  title: string;
  /** 지난 일정 한 줄. 예: '서류 제출 마감 · 11.05 (목)' */
  scheduleText: string;
  /** 답 버튼(B18 순서) */
  answers: ConfirmationAnswer[];
}

function getQuestionTitle(item: StatusConfirmationItem): string | null {
  if (item.schedule.event === 'WINNER_ANNOUNCE' && item.statusFlow === 'HOUSING_SEARCH') {
    return HOUSING_SEARCH_WINNER_TITLE;
  }
  return QUESTION_TITLES[item.schedule.event] ?? null;
}

/** 예: '서류 제출 마감 · 11.05 (목)', '당첨자 발표 · 11.06 (금) 10:00' */
function getScheduleText(item: StatusConfirmationItem): string {
  const { event, sourceLabel, point, date, time } = item.schedule;
  const name = getScheduleEventCodeName(event, sourceLabel);
  // 기간의 끝 날짜면 「마감」을 붙인다. 계약처럼 「마감」이 어색한 일정은 이름만 쓴다.
  const label = point === 'END' && DEADLINE_EVENTS.has(event) ? `${name} 마감` : name;
  const day = formatMonthDotDayWeekday(date);
  return `${label} · ${time ? `${day} ${time}` : day}`;
}

/**
 * 확인 건 → 팝업 문장. 모르는 일정이거나 고를 수 있는 답이 없으면 null(그 건은 묻지 않는다).
 * 모르는 답 코드·저장 방법과 저장하지 않는 답(NONE)은 버튼에서 뺀다.
 */
function toConfirmationQuestion(item: StatusConfirmationItem): ConfirmationQuestion | null {
  const title = getQuestionTitle(item);
  if (!title) {
    return null;
  }
  const answers = item.options
    .filter((option) => SAVE_METHODS.has(option.save))
    .map((option) => ({ option, label: ANSWER_LABELS[option.answer] ?? null }))
    .filter((answer): answer is ConfirmationAnswer => answer.label !== null);
  if (answers.length === 0) {
    return null;
  }
  return { item, title, scheduleText: getScheduleText(item), answers };
}

/** B18 목록 → 팝업에서 차례로 물을 건들. */
export function listConfirmationQuestions(items: StatusConfirmationItem[]): ConfirmationQuestion[] {
  return items
    .map(toConfirmationQuestion)
    .filter((question): question is ConfirmationQuestion => question !== null);
}
