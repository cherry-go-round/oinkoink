package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto;

import java.util.List;

public record Rank(
    String state,
    Integer value,
    List<String> basisRuleIds,
    List<String> evidenceClauseIds) {
}
