package com.oinkoink.domain.member.profile.application.exception;



/**
 * 아직 답하지 않은 온보딩 질문이 있어 완료할 수 없다(명세 U2 {@code ONBOARDING_INCOMPLETE}). presentation에서 409로 변환한다.
 */
public class OnboardingIncompleteException extends RuntimeException {

    private final int resumeStep;

    public OnboardingIncompleteException(int resumeStep) {
        super("답하지 않은 온보딩 단계가 있습니다: " + resumeStep);
        this.resumeStep = resumeStep;
    }

    /** 이어서 답할 첫 단계 */
    public int getResumeStep() {
        return resumeStep;
    }
}
