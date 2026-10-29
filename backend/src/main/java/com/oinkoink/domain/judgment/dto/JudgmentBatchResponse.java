package com.oinkoink.domain.judgment.dto;

import java.util.List;

public record JudgmentBatchResponse(String requestId, List<BatchItem> results) {
}
