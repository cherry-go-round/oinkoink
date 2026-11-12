// 「결격 사유에 해당하는지 확인해요」 목록(-485)의 확인 상태와 체크 반영. 화면을 그리지 않는 계산만 둔다.
// 체크는 판정 결과와 무관하다(A3 `checked`, A31·A32 -665). 상태·개수는 BE가 내리지 않아 FE가 센다.

import { isDirectCheckCondition } from './labels';
import type { ConditionsResponse, EligibilityCondition } from './types';

/** BEFORE: 체크 0개(확인 전), IN_PROGRESS: 일부(확인 중), DONE: 전부(확인 완료) */
export type DirectCheckState = 'BEFORE' | 'IN_PROGRESS' | 'DONE';

export interface DirectCheckProgress {
  state: DirectCheckState;
  checkedCount: number;
  totalCount: number;
}

/**
 * 직접 확인 줄의 확인 상태. 직접 확인이 아닌 줄은 세지 않는다.
 * `checked`가 null인 직접 확인 줄(체크 칸이 생기기 전 응답)은 체크 안 함으로 센다.
 */
export function getDirectCheckProgress(conditions: EligibilityCondition[]): DirectCheckProgress {
  const directChecks = conditions.filter(isDirectCheckCondition);
  const checkedCount = directChecks.filter((condition) => condition.checked === true).length;
  const totalCount = directChecks.length;
  const state: DirectCheckState =
    checkedCount === 0 ? 'BEFORE' : checkedCount < totalCount ? 'IN_PROGRESS' : 'DONE';
  return { state, checkedCount, totalCount };
}

/**
 * A3 응답에서 직접 확인 줄 하나의 체크만 바꾼 새 응답. 저장 응답을 기다리지 않고 화면을 먼저 바꿀 때 쓴다.
 * 직접 확인이 아닌 줄이나 없는 조건이면 그대로 돌려준다.
 */
export function replaceDirectCheck(
  response: ConditionsResponse,
  conditionId: string,
  checked: boolean,
): ConditionsResponse {
  return {
    ...response,
    conditions: response.conditions.map((condition) =>
      condition.conditionId === conditionId && isDirectCheckCondition(condition)
        ? { ...condition, checked }
        : condition,
    ),
  };
}
