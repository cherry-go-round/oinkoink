package com.oinkoink.domain.judgment.assessment.application.dto.response;

/**
 * {@link JudgmentStatus#FAILED}의 까닭(-355). A11 목록 카드 `assessment.failureReason`과 같은 값이다.
 */
public enum AssessmentFailureReason {

    /** 공고 분석이 실패했다(현재 버전의 처리 결과 FAILED). 판정 API는 이때도 NOT_READY로 답한다 */
    ANALYSIS_FAILED,

    /** 판정 API가 계산에 실패했거나 응답을 받지 못했다 */
    REQUEST_FAILED

}
