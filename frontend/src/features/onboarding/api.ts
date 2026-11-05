// 온보딩 U1 단계 저장·U2 완료·U3 내 프로필(docs/api/notice-analysis-api.md). mock 모드에서는 mocks.ts가 답한다.

import { requestApi } from '@/api/client';

import { findFirstUnansweredQuestionId } from './flow';
import { buildStepRequest, type ProfileResponse, toOnboardingAnswers } from './profileMapping';
import type { OnboardingAnswers, OnboardingDraft } from './types';

/**
 * 저장된 진행 상태(U3). 처음이면 null.
 * 답하지 않은 첫 질문부터 이어가고, 모두 답했으면 최종 확인을 연다.
 */
export async function getOnboardingDraft(): Promise<OnboardingDraft | null> {
  const profile = await requestApi<ProfileResponse>('GET', '/members/me/profile');
  const answers = toOnboardingAnswers(profile);
  if (Object.keys(answers).length === 0) {
    return null;
  }
  return { answers, currentScreenId: findFirstUnansweredQuestionId(answers) ?? 'review' };
}

/** 한 단계의 답을 저장한다(U1). 실패하면 ApiError를 던진다. */
export async function saveOnboardingStep(step: number, answers: OnboardingAnswers): Promise<void> {
  await requestApi<ProfileResponse>('PUT', `/members/me/onboarding/steps/${step}`, {
    body: buildStepRequest(step, answers),
  });
}

/** 최종 확인 '확인했어요'(U2). 답하지 않은 질문이 남았으면 409 ONBOARDING_INCOMPLETE. */
export async function completeOnboarding(): Promise<void> {
  await requestApi<ProfileResponse>('POST', '/members/me/onboarding/complete');
}
