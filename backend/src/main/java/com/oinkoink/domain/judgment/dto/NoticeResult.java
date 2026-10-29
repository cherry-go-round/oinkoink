package com.oinkoink.domain.judgment.dto;

public record NoticeResult(
    String result,
    int eligibleCount,
    int totalCount,
    String bestApplyTrackId) {
}
