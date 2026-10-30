package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;

public record Identification(
    String idStatus,
    List<String> usedFields,
    List<String> missingFields,
    List<String> evidenceClauseIds) {
}
