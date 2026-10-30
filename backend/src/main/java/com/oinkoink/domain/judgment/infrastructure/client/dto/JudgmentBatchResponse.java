package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;

public record JudgmentBatchResponse(String requestId, List<BatchItem> results) {
}
