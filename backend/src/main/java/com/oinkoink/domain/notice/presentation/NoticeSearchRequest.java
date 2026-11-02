package com.oinkoink.domain.notice.presentation;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.application.NoticeSearchQuery;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public record NoticeSearchRequest(
    @Size(max = 200) @Nullable String keyword,
    @Size(max = 20) @Nullable List<String> agencies,
    @Size(max = 8) @Nullable List<String> displayTypes,
    @Size(max = 100) @Nullable List<String> productKeys,
    @Schema(description = "법정동 앞 5자리. 시·도 전체 11000, 시·군·구 11680, 전국 ALL")
    @Size(max = 284) @Nullable List<String> regions,
    @Size(max = 4) @Nullable List<String> statuses,
    @Size(max = 30) @Nullable List<String> applicantTypes,
    @Size(max = 5) @Nullable List<String> results,
    @Nullable Boolean includeClosed,
    @Min(0) @Nullable Integer page) {

    public NoticeSearchQuery toQuery() {
        return new NoticeSearchQuery(keyword == null ? "" : keyword.strip(),
            NoticeSearchQuery.values(agencies), NoticeSearchQuery.values(displayTypes),
            NoticeSearchQuery.values(productKeys), NoticeSearchQuery.values(regions),
            NoticeSearchQuery.values(statuses), NoticeSearchQuery.values(applicantTypes),
            NoticeSearchQuery.values(results), Boolean.TRUE.equals(includeClosed), page == null ? 0 : page);
    }
}
