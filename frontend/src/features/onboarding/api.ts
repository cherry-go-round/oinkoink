// 온보딩 진행 상태 저장·불러오기. 지금은 앱이 켜져 있는 동안만 메모리에 두는 목 구현이다.
// 서버 저장(S15P31A303-331)에서 함수 이름과 타입은 그대로 두고 본문만 실제 API 호출로 바꾼다.

import type { OnboardingDraft } from './types';

let savedDraft: OnboardingDraft | null = null;

/** 저장된 진행 상태. 처음이면 null. */
export async function getOnboardingDraft(): Promise<OnboardingDraft | null> {
  return savedDraft;
}

/** 질문 하나를 마칠 때마다 지금까지의 답과 현재 질문을 저장한다. */
export async function saveOnboardingDraft(draft: OnboardingDraft): Promise<void> {
  savedDraft = draft;
}
