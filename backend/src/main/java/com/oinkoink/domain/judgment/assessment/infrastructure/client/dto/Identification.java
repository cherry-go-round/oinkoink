package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto;

import java.util.List;

public record Identification(
    String idStatus,
    List<String> usedFields,
    List<String> missingFields,
    List<String> evidenceClauseIds,
    // 유형 구분 조건의 재료(-284). 조건이 없으면 null
    Display display) {
}
