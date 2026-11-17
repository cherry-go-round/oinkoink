package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition;

import java.util.List;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;

/**
 * 판정 조건의 결과.
 *
 * @param topicCode 대상 항목 코드(명세의 itemCode). 이전 기록에는 없을 수 있다.
 * @param unknownFields USER_UNKNOWN으로 확인이 필요해진 항목. 이전 기록에는 없을 수 있다.
 */
public record Condition(
    String ruleId,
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
    List<String> unknownFields,
    Display display) {
}
