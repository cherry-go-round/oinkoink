package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request;

import java.time.LocalDate;
import java.util.List;

/**
 * 묶음 판정 요청({@code POST /internal/judgments/batch}). 한 번에 100건까지다(183 R7).
 */
public record JudgmentBatchRequest(
    String requestId,
    LocalDate judgeDate,
    Person person,
    List<NoticeContext> items) {
}
