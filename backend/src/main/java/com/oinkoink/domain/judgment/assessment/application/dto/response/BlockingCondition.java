package com.oinkoink.domain.judgment.assessment.application.dto.response;

import org.jspecify.annotations.Nullable;

/**
 * NO_MATCH를 만든 조건(명세 A1·A2 `blockingConditions[]`). 신청 구분의 유형 구분 조건에서 만든다.
 *
 * @param comparison 비교 재료. 유형 구분 조건이 비교 꼴이 아니면 null
 */
public record BlockingCondition(
    String conditionId,
    String itemCode,
    String subjectLabel,
    String sourceLabel,
    String target,
    @Nullable Comparison comparison) {
}
