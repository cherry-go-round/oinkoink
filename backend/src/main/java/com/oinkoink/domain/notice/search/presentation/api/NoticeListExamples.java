package com.oinkoink.domain.notice.search.presentation.api;


public final class NoticeListExamples {

    public static final String EMPTY = """
        {"success":true,"data":{"asOf":"2026-11-02T12:00:00+09:00","items":[],"page":0,"size":20,
        "totalCount":0,"hasNext":false,"regionUnknownCount":0,
        "resultFilter":{"available":false,"unavailableReason":"NOT_EVALUATED"}}}
        """;

    private NoticeListExamples() {
    }
}
