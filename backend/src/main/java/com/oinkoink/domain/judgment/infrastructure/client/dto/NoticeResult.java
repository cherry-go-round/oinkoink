package com.oinkoink.domain.judgment.infrastructure.client.dto;

public record NoticeResult(
    String result,
    int eligibleCount,
    int totalCount,
    String bestApplyTrackId) {
}
