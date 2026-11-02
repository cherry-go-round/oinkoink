package com.oinkoink.domain.notice.presentation;

import java.util.ArrayList;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.application.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.application.NoticeSearchQuery;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record NoticeSearchRequest(
    @Size(max = 3) @Nullable List<String> receiptStatus,
    @Size(max = 284) @Nullable List<String> region,
    @Nullable Boolean regionUnknown,
    @Size(max = 6) @Nullable List<String> applicantType,
    @Size(max = 8) @Nullable List<String> displayType,
    @Size(max = 3) @Nullable List<String> agency,
    @Size(max = 5) @Nullable List<String> result,
    @Size(max = 200) @Nullable String q,
    @Min(0) @Nullable Integer page,
    @Min(1) @Max(20) @Nullable Integer size) {

    public NoticeSearchQuery toQuery() {
        List<String> statuses = new ArrayList<>();
        List<String> requested = receiptStatus == null || receiptStatus.isEmpty()
            ? List.of("UPCOMING", "OPEN") : receiptStatus;
        for (String status : requested) {
            switch (status) {
                case "OPEN" -> statuses.add("RECEIVING");
                case "UPCOMING" -> statuses.addAll(List.of("BEFORE_RECEIPT", "UNKNOWN"));
                case "CLOSED" -> statuses.add("CLOSED");
                default -> throw new InvalidNoticeFilterException();
            }
        }
        return new NoticeSearchQuery(
            q == null ? "" : q.strip(),
            NoticeSearchQuery.values(agency),
            NoticeSearchQuery.values(displayType),
            List.of(),
            NoticeSearchQuery.values(region),
            statuses,
            NoticeSearchQuery.values(applicantType),
            NoticeSearchQuery.values(result),
            requested.contains("CLOSED"),
            page == null ? 0 : page,
            size == null ? 20 : size,
            Boolean.TRUE.equals(regionUnknown));
    }
}
