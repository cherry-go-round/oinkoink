package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto;

import java.util.List;

/**
 * 경로별 물을 칸. purpose: TRACK_ID·ELIGIBILITY·RANK·POINTS(-270 C1).
 */
public record AskField(
    int order,
    String purpose,
    String kind,
    String field,
    String memberId,
    List<String> forRuleIds,
    ScopeUnit scopeUnit) {
}
