package com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response;

import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;

/** 진행 중({@code ApplicationScope.ACTIVE}) 신청 기록 목록 응답(A22). */
public record ActiveApplicationsResponse(OffsetDateTime asOf, List<Item> items) {
    public record Item(String applicationId, @Nullable String noticeId, @Nullable String agency,
        String noticeTitle, boolean corrected, @Nullable String statusFlow, String status,
        @Nullable String applicantType, @Nullable String supplyClass, @Nullable Assessment assessment,
        MultipleApplicationGuidanceResponse.@Nullable Item multipleApplicationNotice) { }

    public record Assessment(String assessmentState, @Nullable String failureReason, @Nullable Rank rank) { }

    public record Rank(String state, @Nullable Integer value) { }
}
