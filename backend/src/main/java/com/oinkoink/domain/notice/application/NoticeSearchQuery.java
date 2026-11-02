package com.oinkoink.domain.notice.application;

import java.util.List;

import org.jspecify.annotations.Nullable;

/** 필터 축 안은 OR, 축 사이는 AND다. 빈 목록은 해당 축의 조건 없음이다. */
public record NoticeSearchQuery(String keyword, List<String> agencies, List<String> displayTypes,
    List<String> productKeys, List<String> regions, List<String> statuses, List<String> applicantTypes,
    List<String> results, boolean includeClosed, int page) {

    public static NoticeSearchQuery empty() {
        return new NoticeSearchQuery("", List.of(), List.of(), List.of(), List.of(), List.of(),
            List.of(), List.of(), false, 0);
    }

    public static List<String> values(@Nullable List<String> values) {
        return values == null ? List.of() : List.copyOf(values);
    }
}
