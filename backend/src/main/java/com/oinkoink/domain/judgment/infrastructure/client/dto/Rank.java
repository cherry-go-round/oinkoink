package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;

public record Rank(
    String state,
    Integer value,
    List<String> basisRuleIds,
    List<String> evidenceClauseIds) {
}
