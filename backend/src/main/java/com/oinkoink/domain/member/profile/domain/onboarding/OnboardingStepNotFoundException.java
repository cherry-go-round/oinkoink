package com.oinkoink.domain.member.profile.domain.onboarding;

/**
 * 온보딩 단계 번호가 1~8이 아니다(명세 U1 {@code ONBOARDING_STEP_NOT_FOUND}). presentation에서 404로 변환한다.
 */
public class OnboardingStepNotFoundException extends RuntimeException {

    public OnboardingStepNotFoundException(int step) {
        super("없는 온보딩 단계입니다: " + step);
    }
}
