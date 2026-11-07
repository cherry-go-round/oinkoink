// 추가 질문 칸의 답·보이기 조건·체크 목록. 화면과 상관없는 순수 함수다.

import { buildStepRequest } from '@/features/onboarding/profileMapping';
import type { ProfileItem } from '@/features/onboarding/profileMapping';
import { STEP_COUNT } from '@/features/onboarding/questions';
import type { OnboardingAnswers } from '@/features/onboarding/types';

import {
  ADDITIONAL_FIELDS,
  ADDITIONAL_GROUPS,
  CHECKLIST_GROUP_CODES,
  type FieldCondition,
} from './additionalFields';
import type { AdditionalAnswers } from './types';

const GATE_PREFIX = 'gate:';
const CHECKLIST_PREFIX = 'checklist:';

/** 칼럼 키별 답한 값. 칸을 보일 조건을 따질 때 쓴다. */
export type ConditionContext = Record<string, unknown>;

export function isGateOnlyField(id: string): boolean {
  return id.startsWith(GATE_PREFIX);
}

export function getChecklistId(groupCode: string): string {
  return `${CHECKLIST_PREFIX}${groupCode}`;
}

export function isChecklistGroup(groupCode: string): boolean {
  return CHECKLIST_GROUP_CODES.includes(groupCode);
}

/**
 * 칸의 답. 칼럼 없는 앞 질문(`gate:`)은 따로 고른 답이 없으면 뒤 칸의 상태로 정한다:
 * 뒤 칸에 답이 있으면 「네」, 뒤 칸이 모두 해당 없음이면 「아니요」, 그 밖은 미입력.
 */
export function getFieldItem(id: string, answers: AdditionalAnswers): ProfileItem | undefined {
  const own = answers[id];
  if (own !== undefined || !isGateOnlyField(id)) {
    return own;
  }
  const dependents = (ADDITIONAL_FIELDS[id]?.dependentKeys ?? []).map((key) => answers[key]);
  if (dependents.some((item) => item?.state === 'ANSWERED' || item?.state === 'UNKNOWN')) {
    return { key: id, state: 'ANSWERED', value: true };
  }
  if (dependents.length > 0 && dependents.every((item) => item?.state === 'NOT_APPLICABLE')) {
    return { key: id, state: 'ANSWERED', value: false };
  }
  return undefined;
}

/** 온보딩 답과 추가 질문 답을 칼럼 키별 값으로 모은다. */
export function buildConditionContext(
  answers: OnboardingAnswers,
  additionalAnswers: AdditionalAnswers,
): ConditionContext {
  const context: ConditionContext = {};
  for (let step = 1; step <= STEP_COUNT; step += 1) {
    for (const input of buildStepRequest(step, answers).answers) {
      if (input.state === 'ANSWERED') {
        context[input.key] = input.value;
      }
    }
  }
  for (const item of Object.values(additionalAnswers)) {
    if (item.state === 'ANSWERED' && !isGateOnlyField(item.key)) {
      context[item.key] = item.value;
    }
  }
  return context;
}

export function isConditionMet(condition: FieldCondition, context: ConditionContext): boolean {
  if ('all' in condition) {
    return condition.all.every((item) => isConditionMet(item, context));
  }
  if ('any' in condition) {
    return condition.any.some((item) => isConditionMet(item, context));
  }
  const actual = context[condition.column];
  switch (condition.op) {
    case 'EQ':
      return actual === condition.value;
    case 'GT':
      return typeof actual === 'number' && actual > (condition.value as number);
    case 'CONTAINS_ANY':
      return (
        Array.isArray(actual) &&
        actual.some((value) => (condition.value as unknown[]).includes(value))
      );
    default:
      // 모르는 조건은 숨긴다. 표를 다시 뽑을 때 새 조건을 더한다.
      return false;
  }
}

function isGateOpen(item: ProfileItem | undefined, opensOn: (boolean | string)[]): boolean {
  if (item?.state !== 'ANSWERED') {
    return false;
  }
  return Array.isArray(item.value)
    ? item.value.some((value) => opensOn.includes(value as string))
    : opensOn.includes(item.value as boolean | string);
}

/** 칸을 보일지. 보이기 조건과 앞 질문 답을 모두 따진다. */
export function isFieldVisible(
  id: string,
  answers: AdditionalAnswers,
  context: ConditionContext,
): boolean {
  const field = ADDITIONAL_FIELDS[id];
  if (field === undefined) {
    return false;
  }
  if (field.shownWhen && !isConditionMet(field.shownWhen, context)) {
    return false;
  }
  if (field.gate) {
    return (
      isFieldVisible(field.gate.id, answers, context) &&
      isGateOpen(getFieldItem(field.gate.id, answers), field.gate.opensOn)
    );
  }
  return true;
}

export function listGroupFieldIds(groupCode: string): string[] {
  return Object.keys(ADDITIONAL_FIELDS).filter((id) => ADDITIONAL_FIELDS[id].group === groupCode);
}

export function listStepGroupCodes(step: number): string[] {
  return ADDITIONAL_GROUPS.filter((group) => group.step === step).map((group) => group.code);
}

/** 체크 목록 항목: 앞 질문 없이 처음부터 보이는 예/아니오 칸 */
export function listChecklistItemIds(
  groupCode: string,
  answers: AdditionalAnswers,
  context: ConditionContext,
): string[] {
  return listGroupFieldIds(groupCode).filter(
    (id) =>
      ADDITIONAL_FIELDS[id].type === 'YES_NO' &&
      ADDITIONAL_FIELDS[id].gate === undefined &&
      isFieldVisible(id, answers, context),
  );
}

/**
 * 체크 목록에서 하나를 고르거나 푼다. 고르지 않은 항목은 아니요로 둔다.
 * itemId가 null이면 「해당 없음」이라 모두 아니요다.
 */
export function updateChecklist(
  answers: AdditionalAnswers,
  itemIds: string[],
  itemId: string | null,
): AdditionalAnswers {
  const next = { ...answers };
  for (const id of itemIds) {
    const current = getFieldItem(id, answers);
    const isChecked = current?.state === 'ANSWERED' && current.value === true;
    const value = id === itemId ? !isChecked : itemId === null ? false : isChecked;
    next[id] = { key: id, state: 'ANSWERED', value };
  }
  return next;
}
