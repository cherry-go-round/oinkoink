// 영역 수정 입력을 저장 요청으로 바꾼다.

import type { ProfileItem } from '@/features/onboarding/profileMapping';
import { regionEntries } from '@/utils/region/regionData';

import {
  type ConditionContext,
  getFieldItem,
  isFieldVisible,
  isGateOnlyField,
} from './additionalAnswers';
import { ADDITIONAL_FIELDS } from './additionalFields';
import type { AdditionalAnswerInput, AdditionalAnswers } from './types';

function findProvinceCode(districtCode: string): string | undefined {
  return regionEntries.find((entry) => entry.code === districtCode)?.provinceCode;
}

function isSameItem(before: ProfileItem | undefined, after: ProfileItem): boolean {
  return (
    before?.state === after.state && JSON.stringify(before.value) === JSON.stringify(after.value)
  );
}

function toInputs(item: ProfileItem): AdditionalAnswerInput[] {
  if (item.state === 'UNKNOWN' || item.state === 'NOT_APPLICABLE') {
    return [{ key: item.key, state: item.state }];
  }
  if (item.state !== 'ANSWERED') {
    return [];
  }
  const sidoKey = ADDITIONAL_FIELDS[item.key]?.sidoKey;
  const input: AdditionalAnswerInput = { key: item.key, state: 'ANSWERED', value: item.value };
  return sidoKey === undefined
    ? [input]
    : [{ key: sidoKey, state: 'ANSWERED', value: findProvinceCode(item.value as string) }, input];
}

/**
 * 바뀐 추가 질문 답만 보낸다. 지역은 시·도 칸을 함께 보낸다.
 * 칼럼 없는 앞 질문(`gate:`)은 보내지 않고, 아니요면 뒤 칸을 해당 없음으로 보낸다.
 * 앞 질문이 닫혀 안 보이게 된 칸에 답이 있었으면 해당 없음으로 보낸다.
 */
export function buildAdditionalAnswerInputs(
  before: AdditionalAnswers,
  after: AdditionalAnswers,
  context: ConditionContext,
): AdditionalAnswerInput[] {
  const inputs = new Map<string, AdditionalAnswerInput>();
  for (const item of Object.values(after)) {
    if (isGateOnlyField(item.key)) {
      if (item.state === 'ANSWERED' && item.value === false) {
        for (const key of ADDITIONAL_FIELDS[item.key]?.dependentKeys ?? []) {
          if (before[key]?.state !== 'NOT_APPLICABLE') {
            inputs.set(key, { key, state: 'NOT_APPLICABLE' });
          }
        }
      }
      continue;
    }
    if (!isSameItem(before[item.key], item)) {
      toInputs(item).forEach((input) => inputs.set(input.key, input));
    }
  }
  for (const [id, field] of Object.entries(ADDITIONAL_FIELDS)) {
    const previous = getFieldItem(id, before);
    const wasAnswered = previous?.state === 'ANSWERED' || previous?.state === 'UNKNOWN';
    if (field.gate && !isGateOnlyField(id) && wasAnswered && !isFieldVisible(id, after, context)) {
      inputs.set(id, { key: id, state: 'NOT_APPLICABLE' });
    }
  }
  return [...inputs.values()];
}
