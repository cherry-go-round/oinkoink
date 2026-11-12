package com.oinkoink.domain.housingapplication.applicationrecord.presentation.schedule.api;

/** 다음 할 일(B17) 문서의 JSON 예시. 값은 샘플 공고(제주 청년매입)의 서류제출 대상 기록을 줄인 것이다. */
final class NextTaskExamples {

    static final String NEXT_TASKS = """
        {"success":true,"data":{"asOf":"2026-10-21T10:00:00+09:00","applicationId":"1024","noticeLinked":true,
        "status":"DOCUMENT_TARGET","statusFlow":"STANDARD","guide":"SUBMIT_DOCUMENTS",
        "due":{"event":"DOC_SUBMIT","point":"END","sourceLabel":"대상자 서류제출 10.27(화) ~ 10.28(수) 10:00~16:00",
        "dateStatus":"FIXED","date":"2026-10-28","time":"16:00"},"trackNeeded":false,"tasks":[
        {"taskKey":"NOTICE:NA-M08-doc-submit","source":"NOTICE","actionKind":"DOC_SUBMIT","title":"서류제출대상자 서류 제출",
        "methodText":"LH청약플러스 온라인 제출","due":{"dateStatus":"FIXED","point":"END","date":"2026-10-28",
        "time":"16:00"},"verified":true,"documentStage":"REVIEW","current":true,"completed":false},
        {"taskKey":"NOTICE:NA-M08-house-select","source":"NOTICE","actionKind":"HOUSE_SELECT","title":"동호 선택",
        "methodText":null,"due":null,"verified":false,"documentStage":null,"current":false,"completed":null}]}}
        """;

    static final String UNAUTHORIZED = """
        {"success":false,"error":{"code":"UNAUTHORIZED","message":"로그인이 필요합니다."}}
        """;

    static final String APPLICATION_NOT_FOUND = """
        {"success":false,"error":{"code":"APPLICATION_NOT_FOUND","message":"신청 기록이 없습니다."}}
        """;

    private NextTaskExamples() {
    }
}
