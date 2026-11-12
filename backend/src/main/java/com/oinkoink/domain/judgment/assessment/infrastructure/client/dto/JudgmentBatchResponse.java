package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto;

import java.util.List;

public record JudgmentBatchResponse(String requestId, List<BatchItem> results) {
}
