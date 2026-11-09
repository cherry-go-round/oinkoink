// 07-5 확인 건 → 화면 문장(Figma 07 `PRE-04·APP 07-5 지난 일정 결과 확인 · 확정`).
// B18은 답 코드만 주고 문장은 FE가 만든다. 모르는 일정·답 코드는 화면에 내지 않는다.

import { getScheduleEventCodeName } from '@/features/announcementDetail/labels';
import { formatMonthDotDayWeekday } from '@/utils/date';

import type { StatusConfirmationItem, StatusConfirmationOption } from './types';

interface Question {
  title: string;
  description: string;
}

const QUESTIONS: Record<string, Question> = {
  DOC_TARGET_ANNOUNCE: {
    title: '서류제출 대상이 됐나요?',
    description:
      '서류제출 대상자 발표일이 지났어요. 알려 주시면 신청 상태와 다음 할 일을 맞춰 드려요.',
  },
  WINNER_ANNOUNCE: {
    title: '결과가 어떻게 됐나요?',
    description: '당첨자 발표일이 지났어요. 결과를 알려 주시면 신청 상태를 바꿔 둘게요.',
  },
  DOC_SUBMIT: {
    title: '서류를 냈나요?',
    description: '서류 제출 마감일이 지났어요. 알려 주시면 신청 상태와 다음 할 일을 맞춰 드려요.',
  },
  CONTRACT: {
    title: '계약했나요?',
    description: '계약 예정일이 지났어요. 계약을 마쳤으면 신청 상태를 계약 완료로 바꿔 둘게요.',
  },
};

const ANSWER_LABELS: Record<string, string> = {
  DOCUMENT_TARGET: '대상이 됐어요',
  SELECTED: '당첨됐어요',
  RESERVE: '예비입주자예요',
  HOUSING_SELECTED: '입주대상자로 선정됐어요',
  NOT_SELECTED: '선정되지 않았어요',
  SUBMITTED_DOCUMENTS: '제출했어요',
  NOT_SUBMITTED: '내지 못했어요',
  CONTRACTED: '계약했어요',
  CHANGE_STATUS: '다른 상태로 바꿀게요',
  NOT_YET: '아직 몰라요',
};

const SAVE_METHODS = new Set(['STATUS', 'SUBMISSION', 'STATUS_SHEET', 'NONE']);

const DEADLINE_EVENTS = new Set(['DOC_SUBMIT', 'APPLY']);

/** 화면에 낼 답 버튼 하나. */
export interface ConfirmationAnswer {
  option: StatusConfirmationOption;
  label: string;
}

/** 시트에 그릴 확인 건 하나. */
export interface ConfirmationQuestion {
  item: StatusConfirmationItem;
  title: string;
  description: string;
  /** 지난 일정 한 줄. 예: '서류 제출 마감 · 11.05 (목)' */
  scheduleText: string;
  /** 큰 버튼으로 보이는 답(B18 순서) */
  answers: ConfirmationAnswer[];
  /** 「아직 몰라요」. 저장하지 않는 답(NONE)이 없으면 null */
  laterAnswer: ConfirmationAnswer | null;
}

function getAnswerLabel(item: StatusConfirmationItem, answer: string): string | null {
  if (answer === 'NOT_SELECTED' && item.schedule.event === 'DOC_TARGET_ANNOUNCE') {
    return '대상이 아니에요';
  }
  if (answer === 'NOT_YET' && item.schedule.event === 'CONTRACT') {
    return '아직이에요';
  }
  return ANSWER_LABELS[answer] ?? null;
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
 * 확인 건 → 시트 문장. 모르는 일정이거나 고를 수 있는 답이 없으면 null(그 건은 묻지 않는다).
 * 모르는 답 코드·저장 방법은 버튼에서 뺀다.
 */
export function toConfirmationQuestion(item: StatusConfirmationItem): ConfirmationQuestion | null {
  const question = QUESTIONS[item.schedule.event];
  if (!question) {
    return null;
  }
  const known = item.options
    .filter((option) => SAVE_METHODS.has(option.save))
    .map((option) => ({ option, label: getAnswerLabel(item, option.answer) }))
    .filter((answer): answer is ConfirmationAnswer => answer.label !== null);
  const answers = known.filter((answer) => answer.option.save !== 'NONE');
  if (answers.length === 0) {
    return null;
  }
  return {
    item,
    ...question,
    scheduleText: getScheduleText(item),
    answers,
    laterAnswer: known.find((answer) => answer.option.save === 'NONE') ?? null,
  };
}

/** B18 목록 → 시트에서 차례로 물을 건들. */
export function listConfirmationQuestions(items: StatusConfirmationItem[]): ConfirmationQuestion[] {
  return items
    .map(toConfirmationQuestion)
    .filter((question): question is ConfirmationQuestion => question !== null);
}
