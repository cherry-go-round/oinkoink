package com.oinkoink.domain.housingapplication.application;

import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

/** 홈의 진행 중 신청 카드 응답. */
public record HomeApplicationsResponse(OffsetDateTime asOf, List<Item> items) {
    public record Item(String applicationId, @Nullable String noticeId, @Nullable String agency,
        String noticeTitle, boolean corrected, @Nullable String statusFlow, String status,
        @Nullable String applicantType, @Nullable String supplyClass, @Nullable Assessment assessment,
        @Nullable MultipleApplicationNotice multipleApplicationNotice) { }

    public record Assessment(String assessmentState, @Nullable String failureReason, @Nullable Rank rank) { }

    public record Rank(String state, @Nullable Integer value) { }

    public record MultipleApplicationNotice(String message) { }
}
