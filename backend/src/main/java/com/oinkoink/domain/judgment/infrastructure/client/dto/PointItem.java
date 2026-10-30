package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;

/**
 * 가점 규칙 한 줄. 항목 단위로 바뀔 예정이다(-270 C3, -275).
 */
public record PointItem(
    String ruleId,
    String label,
    int points,
    String state,
    List<String> evidenceClauseIds,
    List<String> proofDocRequirementIds) {
}
