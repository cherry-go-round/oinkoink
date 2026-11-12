package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track;

import java.util.List;

public record Rank(
    String state,
    Integer value,
    List<String> basisRuleIds,
    List<String> evidenceClauseIds) {
}
