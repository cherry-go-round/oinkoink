// 내 정보 영역 수정 주소(`/my-info/edit/[step]`)의 단계 값.

import { STEP_LABELS } from '@/features/onboarding/questions';

/** 주소의 단계 값을 영역 번호로 읽는다. 수정할 수 있는 영역이 아니면 null. */
export function parseEditStep(step: string): number | null {
  const stepNumber = Number(step);
  return STEP_LABELS[stepNumber] === undefined ? null : stepNumber;
}
