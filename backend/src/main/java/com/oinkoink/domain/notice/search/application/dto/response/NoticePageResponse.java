package com.oinkoink.domain.notice.search.application.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

/** A11 공개 목록 계약. 상세로 전달할 유형 칩은 applicantTypes와 별도로 제공한다. */
public record NoticePageResponse(
    OffsetDateTime asOf,
    int page,
    int size,
    boolean hasNext,
    long totalCount,
    long regionUnknownCount,
    ResultFilter resultFilter,
    List<Item> items) {

    public record ResultFilter(boolean available, @Nullable String unavailableReason) {
    }

    public record Item(
        String noticeId,
        String title,
        String agency,
        @Nullable String displayType,
        @Nullable String supplyTypeName,
        @Nullable RegionSummary region,
        Receipt receipt,
        boolean firstComeFirstServed,
        boolean canceled,
        boolean corrected,
        boolean bookmarked,
        List<String> applicantTypes,
        List<NoticeListResponse.ApplicantChip> applicantTypeChips,
        @Nullable Long totalUnits,
        Assessment assessment) {
    }

    public record RegionSummary(boolean nationwide, @Nullable Region first, int otherCount) {
    }

    public record Region(String province, @Nullable String district) {
    }

    /** time은 원문에 명시된 HH:mm만 제공한다. 날짜만 있으면 null이다. */
    public record DateTime(LocalDate date, @Nullable String time) {
    }

    public record Receipt(
        String status,
        @Nullable String dateStatus,
        @Nullable DateTime start,
        @Nullable DateTime end,
        boolean rolling,
        List<Round> rounds) {
    }

    public record Round(
        String applyTrackId,
        String sourceLabel,
        @Nullable DateTime start,
        @Nullable DateTime end,
        String status) {
    }

    public record Assessment(
        String assessmentState,
        @Nullable String failureReason,
        @Nullable String result,
        @Nullable Integer bestRank,
        @Nullable Integer eligibleUnitCount,
        @Nullable Integer totalUnitCount) {
    }
}
