package com.oinkoink.domain.housingapplication.applicationrecord.presentation.confirmation.api;

/** 상태 확인 건(B18)·숨김 저장(B19) 문서의 JSON 예시. 값은 샘플 공고(제주 청년매입)를 줄인 것이다. */
final class StatusConfirmationExamples {

    static final String CONFIRMATIONS = """
        {"success":true,"data":{"asOf":"2026-10-21T10:00:00+09:00","items":[
        {"confirmationKey":"SUBMITTED:DOC_TARGET_ANNOUNCE","applicationId":"1024","noticeId":"N-M08",
        "title":"[제주지역본부-제주시] 청년 매입임대주택 예비입주자 모집 공고","status":"SUBMITTED",
        "statusFlow":"STANDARD","schedule":{"event":"DOC_TARGET_ANNOUNCE",
        "sourceLabel":"서류제출 대상자 발표 10.19(월) 16:00 이후","point":null,"date":"2026-10-19","time":"16:00"},
        "options":[
        {"answer":"DOCUMENT_TARGET","save":"STATUS","status":"DOCUMENT_TARGET","terminationReason":null,"stage":null},
        {"answer":"NOT_SELECTED","save":"STATUS","status":"CLOSED","terminationReason":"NOT_SELECTED","stage":null},
        {"answer":"NOT_YET","save":"NONE","status":null,"terminationReason":null,"stage":null}]}]}}
        """;

    static final String SUCCESS = """
        {"success":true}
        """;

    static final String VALIDATION_FAILED = """
        {"success":false,"error":{"code":"VALIDATION_FAILED","message":"입력값을 확인해 주세요."}}
        """;

    static final String UNAUTHORIZED = """
        {"success":false,"error":{"code":"UNAUTHORIZED","message":"로그인이 필요합니다."}}
        """;

    static final String APPLICATION_NOT_FOUND = """
        {"success":false,"error":{"code":"APPLICATION_NOT_FOUND","message":"신청 기록이 없습니다."}}
        """;

    private StatusConfirmationExamples() {
    }
}
