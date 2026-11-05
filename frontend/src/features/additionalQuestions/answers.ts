// 시트의 입력값을 A23 요청으로 바꾸는 곳. 값 모양은 API 문서 「`value` 모양」을 따른다.

import {
  formatDotDate,
  getTodayDateKey,
  isFutureDate,
  parseDateInput,
} from '@/features/onboarding/dates';
import { regionEntries } from '@/utils/region/regionData';

import type {
  AdditionalQuestion,
  AnswerValue,
  QuestionField,
  SaveAnswerRequest,
  QuestionAnswer,
} from './types';

/** 칸마다 입력 중인 값. 날짜는 `YYYY.MM.DD` 글자, 지역은 시·군·구 코드 하나로 둔다. */
export type QuestionDraft = Record<string, AnswerValue>;

const INVALID_DATE_MESSAGE = '날짜를 다시 확인해 주세요.';
export const FUTURE_DATE_MESSAGE = '오늘 이전 날짜로 입력해 주세요.';
const RANK_MIN_MESSAGE = '1 이상으로 입력해 주세요.';
// 앞으로의 날짜도 답이 되는 질문. 보호종료일은 예정일로 답할 수 있다.
const FUTURE_DATE_QUESTION_CODES = ['Q14-2'];
const RANK_UNIT = '순위';
// 숫자 칸 자릿수. 일수는 천 일을 넘을 수 있고, 횟수·개월은 세 자리면 충분하다.
const DAY_UNIT = '일';
const DAY_MAX_DIGITS = 5;
const NUMBER_MAX_DIGITS = 3;
const FULL_DATE_LENGTH = 10;

export function getDraftKey(subjectId: string, fieldKey: string): string {
  return `${subjectId}/${fieldKey}`;
}

/** 지역은 칸이 둘이어도 입력 부품이 하나라서 가장 아래 칸에 코드를 둔다. */
export function getRegionField(question: AdditionalQuestion): QuestionField {
  return question.fields[question.fields.length - 1];
}

function getNotApplicableOption(field: QuestionField) {
  return field.options.find((option) => option.answerState === 'NOT_APPLICABLE');
}

function findRegionCode(fullName: string): string | null {
  return regionEntries.find((entry) => entry.fullName === fullName)?.code ?? null;
}

function getDraftFromAnswer(
  question: AdditionalQuestion,
  answer: QuestionAnswer,
): AnswerValue | undefined {
  const field = question.fields.find((candidate) => candidate.fieldKey === answer.fieldKey);
  if (answer.answerState === 'NOT_APPLICABLE') {
    const code = field && getNotApplicableOption(field)?.code;
    if (!code) {
      return undefined;
    }
    return question.inputType === 'MULTI_CHOICE' ? [code] : code;
  }
  if (answer.answerState !== 'ANSWERED') {
    return undefined;
  }
  switch (question.inputType) {
    case 'DATE':
      return typeof answer.value === 'string' ? formatDotDate(answer.value) : undefined;
    case 'REGION':
      return typeof answer.value === 'string' ? findRegionCode(answer.value) : undefined;
    default:
      return answer.value;
  }
}

/** 이미 저장된 답으로 시트를 미리 채운다. 지역은 가장 아래 칸의 답만 쓴다. */
export function createQuestionDraft(question: AdditionalQuestion): QuestionDraft {
  const draft: QuestionDraft = {};
  question.currentAnswers
    .filter(
      (answer) =>
        question.inputType !== 'REGION' || answer.fieldKey === getRegionField(question).fieldKey,
    )
    .forEach((answer) => {
      const value = getDraftFromAnswer(question, answer);
      if (value !== undefined) {
        draft[getDraftKey(answer.subjectId, answer.fieldKey)] = value;
      }
    });
  return draft;
}

function listDraftFields(question: AdditionalQuestion): QuestionField[] {
  return question.inputType === 'REGION' ? [getRegionField(question)] : question.fields;
}

export function getNumberMaxDigits(unit: string | null): number {
  return unit === DAY_UNIT ? DAY_MAX_DIGITS : NUMBER_MAX_DIGITS;
}

export function getNumberMessage(unit: string | null, value: number | null): string | null {
  return unit === RANK_UNIT && value !== null && value < 1 ? RANK_MIN_MESSAGE : null;
}

/** 날짜 칸의 오늘 기준. 앞으로의 날짜가 답이 되는 질문이면 null이다. */
export function getLatestDate(question: AdditionalQuestion, today: string): string | null {
  return FUTURE_DATE_QUESTION_CODES.includes(question.questionCode) ? null : today;
}

function isDraftValueReady(
  question: AdditionalQuestion,
  field: QuestionField,
  value: AnswerValue | undefined,
  today: string,
): boolean {
  if (value === null || value === undefined) {
    return false;
  }
  if (question.inputType === 'DATE') {
    const date = typeof value === 'string' ? parseDateInput(value) : null;
    const latestDate = getLatestDate(question, today);
    return date !== null && (latestDate === null || !isFutureDate(date, latestDate));
  }
  if (question.inputType === 'NUMBER') {
    return getNumberMessage(field.unit, value as number) === null;
  }
  return !Array.isArray(value) || value.length > 0;
}

/** `저장하기`를 누를 수 있는지. 사람이 여럿이면 모두 답해야 한다. */
export function isDraftReady(
  question: AdditionalQuestion,
  draft: QuestionDraft,
  today: string = getTodayDateKey(),
): boolean {
  return question.subjects.every((subject) =>
    listDraftFields(question).every((field) =>
      isDraftValueReady(
        question,
        field,
        draft[getDraftKey(subject.subjectId, field.fieldKey)],
        today,
      ),
    ),
  );
}

/** 날짜 칸 안내. `latestDate`를 주면 그 뒤 날짜를 막는다. */
export function getDateMessage(text: string, latestDate: string | null = null): string | null {
  if (text.length !== FULL_DATE_LENGTH) {
    return null;
  }
  const date = parseDateInput(text);
  if (date === null) {
    return INVALID_DATE_MESSAGE;
  }
  return latestDate !== null && isFutureDate(date, latestDate) ? FUTURE_DATE_MESSAGE : null;
}

function getRegionValue(field: QuestionField, code: AnswerValue | undefined): string | null {
  const entry = regionEntries.find((candidate) => candidate.code === code);
  if (!entry) {
    return null;
  }
  if (field.regionLevel === 'SIDO') {
    return regionEntries.find((item) => item.code === entry.provinceCode)?.fullName ?? null;
  }
  return entry.fullName;
}

function isNotApplicableValue(field: QuestionField, value: AnswerValue | undefined): boolean {
  const code = getNotApplicableOption(field)?.code;
  if (!code) {
    return false;
  }
  return Array.isArray(value) ? (value as string[]).includes(code) : value === code;
}

function buildFieldAnswer(
  question: AdditionalQuestion,
  field: QuestionField,
  subjectId: string,
  draft: QuestionDraft,
): SaveAnswerRequest['answers'][number] {
  const base = { fieldKey: field.fieldKey, subjectId };
  if (question.inputType === 'REGION') {
    const code = draft[getDraftKey(subjectId, getRegionField(question).fieldKey)];
    return { ...base, answerState: 'ANSWERED', value: getRegionValue(field, code) };
  }
  const value = draft[getDraftKey(subjectId, field.fieldKey)];
  if (isNotApplicableValue(field, value)) {
    return { ...base, answerState: 'NOT_APPLICABLE', value: null };
  }
  if (question.inputType === 'DATE') {
    return { ...base, answerState: 'ANSWERED', value: parseDateInput(value as string) };
  }
  return { ...base, answerState: 'ANSWERED', value: value ?? null };
}

/** `저장하기`: 칸이 둘이거나 자녀가 여럿이면 모두 담는다. */
export function buildQuestionAnswers(
  question: AdditionalQuestion,
  draft: QuestionDraft,
): SaveAnswerRequest['answers'] {
  return question.subjects.flatMap((subject) =>
    question.fields.map((field) => buildFieldAnswer(question, field, subject.subjectId, draft)),
  );
}

/** 「잘 모르겠어요, 넘어갈게요」: 시트의 모든 칸을 UNKNOWN으로 보낸다. */
export function buildUnknownAnswers(question: AdditionalQuestion): SaveAnswerRequest['answers'] {
  return question.subjects.flatMap((subject) =>
    question.fields.map((field) => ({
      fieldKey: field.fieldKey,
      subjectId: subject.subjectId,
      answerState: 'UNKNOWN' as const,
      value: null,
    })),
  );
}
