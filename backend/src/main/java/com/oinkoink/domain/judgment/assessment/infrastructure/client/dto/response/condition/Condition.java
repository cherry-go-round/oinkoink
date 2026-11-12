package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition;

import java.util.List;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;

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
    // 모름 때문에 확인 필요(NEEDS_REVIEW, USER_UNKNOWN)가 된 칸(-414). 칸이 없던 기록은 null
    List<String> unknownFields,
    Display display) {
}
