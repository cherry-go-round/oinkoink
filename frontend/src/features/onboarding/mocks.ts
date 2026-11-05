// mock 모드의 온보딩 U1~U3. 앱이 켜져 있는 동안 메모리에 저장하고 U3 모양으로 돌려준다.
// 서버의 후속 질문 정리(NOT_APPLICABLE 등)는 흉내 내지 않고, 보낸 답만 그대로 돌려준다.

import { ApiError } from '@/api/apiError';

import type { OnboardingStepRequest, ProfileItem, ProfileResponse } from './profileMapping';

const items = new Map<string, ProfileItem>();
const savedSteps = new Set<number>();
let children: ProfileResponse['children'] = [];
let isCompleted = false;

function findResumeStep(): number | null {
  for (let step = 1; step <= 8; step += 1) {
    if (!savedSteps.has(step)) {
      return step;
    }
  }
  return null;
}

export function getMockProfile(): ProfileResponse {
  return {
    onboardingCompleted: isCompleted,
    resumeStep: findResumeStep(),
    categories: [{ step: 0, items: [...items.values()] }],
    children,
  };
}

export function saveMockOnboardingStep(step: number, request: OnboardingStepRequest) {
  for (const input of request.answers) {
    items.set(input.key, { key: input.key, state: input.state, value: input.value ?? null });
  }
  if (request.children !== null) {
    children = request.children.map((child, index) => ({
      personId: index + 1,
      birthDate: child.birthDate,
      fetus: child.residentTogether === undefined,
      residentTogether: child.residentTogether ?? null,
    }));
  }
  savedSteps.add(step);
  return getMockProfile();
}

export function completeMockOnboarding() {
  const resumeStep = findResumeStep();
  if (resumeStep !== null) {
    throw new ApiError(409, 'ONBOARDING_INCOMPLETE', `${resumeStep}단계부터 이어서 답해 주세요.`);
  }
  isCompleted = true;
  return getMockProfile();
}
