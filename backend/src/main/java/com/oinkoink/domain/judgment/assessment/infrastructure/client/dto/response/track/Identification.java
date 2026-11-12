package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track;

import java.util.List;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;

public record Identification(
    String idStatus,
    List<String> usedFields,
    List<String> missingFields,
    List<String> evidenceClauseIds,
    // 유형 구분 조건의 재료(-284). 조건이 없으면 null
    Display display) {
}
