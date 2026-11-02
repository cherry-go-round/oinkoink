package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;

public record Condition(
    String ruleId,
    // 대상 항목 코드(-284, 명세 itemCode). 칸이 없던 기록은 null
    String topicCode,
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
