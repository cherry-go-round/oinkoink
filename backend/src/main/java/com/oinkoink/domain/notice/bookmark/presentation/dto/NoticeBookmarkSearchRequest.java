package com.oinkoink.domain.notice.bookmark.presentation.dto;

import java.util.ArrayList;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.detail.application.exception.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.search.application.dto.request.NoticeSearchServiceRequest;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

/** 스크랩은 접수 상태를 생략하면 오래된 마감 공고까지 모두 조회한다. */
public record NoticeBookmarkSearchRequest(
    @Size(max = 3) @Nullable List<String> receiptStatus,
    @Size(max = 284) @Nullable List<String> region,
    @Size(max = 6) @Nullable List<String> applicantType,
    @Size(max = 8) @Nullable List<String> displayType,
    @Size(max = 3) @Nullable List<String> agency,
    @Min(0) @Nullable Integer page,
    @Min(1) @Max(20) @Nullable Integer size) {

    public NoticeSearchServiceRequest toServiceRequest() {
        List<String> statuses = new ArrayList<>();
        for (String status : NoticeSearchServiceRequest.values(receiptStatus)) {
            switch (status) {
                case "OPEN" -> statuses.add("RECEIVING");
                case "UPCOMING" -> statuses.addAll(List.of("BEFORE_RECEIPT", "UNKNOWN"));
                case "CLOSED" -> statuses.add("CLOSED");
                default -> throw new InvalidNoticeFilterException();
            }
        }
        return new NoticeSearchServiceRequest(
            "",
            NoticeSearchServiceRequest.values(agency),
            NoticeSearchServiceRequest.values(displayType),
            List.of(),
            NoticeSearchServiceRequest.values(region),
            statuses,
            NoticeSearchServiceRequest.values(applicantType),
            List.of(),
            true,
            page == null ? 0 : page,
            size == null ? 20 : size,
            false);
    }
}
