package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.api;

/** 서류 준비 진행률(B22) 문서의 JSON 예시. 값은 샘플 공고(제주 청년매입)의 서류제출 대상 기록이다. */
final class DocumentProgressExamples {

    static final String READY = """
        {"success":true,"data":{"applicationId":"1024","progress":"READY","stage":"REVIEW",
        "basis":{"status":"DOCUMENT_TARGET","statusFlow":"STANDARD"},"trackNeeded":false,
        "prepared":3,"total":8,"conditionalCount":2,"groups":[{"acquireType":"POST_FORM","prepared":1,"total":1},
        {"acquireType":"EXTERNAL_ISSUE","prepared":1,"total":6},{"acquireType":"MYMY","prepared":1,"total":1}],
        "deadline":{"event":"DOC_SUBMIT","point":"END","sourceLabel":"대상자 서류제출 10.27(화) ~ 10.28(수) 10:00~16:00",
        "dateStatus":"FIXED","date":"2026-10-28","time":"16:00"}}}
        """;

    static final String DOCUMENT_INFO_MISSING = """
        {"success":true,"data":{"applicationId":"1025","progress":"DOCUMENT_INFO_MISSING","stage":"APPLY",
        "basis":{"status":"SUBMITTED","statusFlow":null},"trackNeeded":false,"prepared":0,"total":0,
        "conditionalCount":0,"groups":[],"deadline":null}}
        """;

    static final String UNAUTHORIZED = """
        {"success":false,"error":{"code":"UNAUTHORIZED","message":"로그인이 필요합니다."}}
        """;

    static final String APPLICATION_NOT_FOUND = """
        {"success":false,"error":{"code":"APPLICATION_NOT_FOUND","message":"신청 기록이 없습니다."}}
        """;

    private DocumentProgressExamples() {
    }
}
