package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response;

public record NoticeResult(
    String result,
    int eligibleCount,
    int totalCount,
    String bestApplyTrackId) {
}
