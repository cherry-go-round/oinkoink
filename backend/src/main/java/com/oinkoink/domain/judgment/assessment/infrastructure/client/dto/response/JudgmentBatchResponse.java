package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response;

import java.util.List;

public record JudgmentBatchResponse(String requestId, List<BatchItem> results) {
}
