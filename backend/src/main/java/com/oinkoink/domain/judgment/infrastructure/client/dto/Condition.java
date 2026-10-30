package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;

public record Condition(
    String ruleId,
    ScopeUnit scopeUnit,
    String recruitUnitId,
    String stage,
    String grade,
    boolean counted,
    String result,
    List<String> reasons,
    String mainReason,
    List<String> tags,
    String conflictGroup,
    List<String> evidenceClauseIds,
    List<String> missingFields,
    Display display) {
}
