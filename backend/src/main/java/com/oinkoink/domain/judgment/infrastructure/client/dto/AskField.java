package com.oinkoink.domain.judgment.infrastructure.client.dto;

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
    String ruleId,
    String question,
    String answerType,
    List<String> options,
    List<String> forRuleIds,
    ScopeUnit scopeUnit) {
}
