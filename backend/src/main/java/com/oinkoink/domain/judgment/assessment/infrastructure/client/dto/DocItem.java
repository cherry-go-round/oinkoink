package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto;

import java.util.List;

public record DocItem(
    String docRequirementId,
    String memberId,
    String decision,
    String reason,
    List<String> missingFields,
    boolean preview) {
}
