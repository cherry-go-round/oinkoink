package com.oinkoink.domain.housingapplication.applicationrecord.presentation.multipleapplication.api;

/** B14·B15 OpenAPI 예시. */
final class NoticeMultipleApplicationExamples {
    static final String NOTICE_DETAIL = """
        {"success":true,"data":{"totalCount":1,"items":[{"applicationId":"1024","restrictionId":"DX-M08-01",
        "restrictionCode":"RESERVE_REPLACED","label":"FUTURE_IMPACT","wording":"RESERVE_FUTURE_MAY_BE_REPLACED",
        "sourceNoticeId":"N-M08","sourceNoticeName":"김제 국민임대","releaseEvent":"STATUS_END",
        "releaseDate":null,"regionCheckRequired":false,"sameTypeNames":[],
        "counterpartNoticeId":"N-SH428","counterpartNoticeName":"서울 국민임대","counterpartStatus":null,
        "recordNoticeId":"N-SH428","recordNoticeName":"서울 국민임대","recordStatus":null,"recordNoticeDate":null,
        "affectedNoticeId":"N-SH428","affectedNoticeName":"서울 국민임대"}]}}
        """;

    static final String RECORDS = """
        {"success":true,"data":{"totalCount":1,"items":[{"applicationId":"1024","restrictionId":"DX-M08-01",
        "restrictionCode":"RESERVE_REPLACED","label":"STATUS_CHECK","wording":"RESERVE_MAY_BE_REPLACED",
        "sourceNoticeId":"N-M08","sourceNoticeName":"김제 국민임대","releaseEvent":"STATUS_END",
        "releaseDate":null,"regionCheckRequired":false,"sameTypeNames":[],
        "counterpartNoticeId":"N-M08","counterpartNoticeName":"김제 국민임대","counterpartStatus":null,
        "recordNoticeId":null,"recordNoticeName":null,"recordStatus":null,"recordNoticeDate":null}]}}
        """;

    private NoticeMultipleApplicationExamples() {
    }
}
