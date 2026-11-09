package com.oinkoink.domain.housingapplication.presentation.api;



/** B14·B15 OpenAPI 예시. */
final class NoticeMultipleApplicationExamples {
    static final String NOTICES = """
        {"success":true,"data":{"totalCount":1,"items":[{"applicationId":"1024","restrictionId":"DX-M08-01",
        "restrictionCode":"DOC_SUBMITTED","label":"CURRENT_RESTRICTION","wording":"RESTRICTED",
        "sourceNoticeId":"N-M08","sourceNoticeName":"제주 청년매입","releaseEvent":"ANNOUNCEMENT",
        "releaseDate":"2026-12-14","regionCheckRequired":false,"sameTypeNames":["청년 매입임대"],
        "counterpartNoticeId":null,"counterpartNoticeName":null,"counterpartStatus":null,
        "recordNoticeId":null,"recordNoticeName":null,"recordStatus":null,"recordNoticeDate":null}]}}
        """;

    private NoticeMultipleApplicationExamples() {
    }
}
