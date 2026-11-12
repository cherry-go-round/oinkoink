package com.oinkoink.domain.housingapplication.applicationrecord.presentation.api;



/**
 * 신청 기록 등록(B10·B11)·수정(B12·B13)·삭제(B7) 문서의 JSON 예시. 공고 연결 예시는 제주 청년매입 개발 샘플이다.
 */
final class HousingApplicationRecordExamples {

    static final String LINKED = """
        {"success":true,"data":{"applicationId":"1024","source":"LINKED","noticeId":"N-M08",
        "trackId":"AT-M08-youth-general","answers":{"applicantType":{"answerState":"NOT_PROVIDED"},
        "supplyClass":{"answerState":"NOT_PROVIDED"},
        "priorityCategory":{"answerState":"ANSWERED","rank":1,"conditionId":"R-M08-05",
        "optionId":"AT-M08-youth-general:R-M08-05","basis":"USER"}},
        "manualNotice":null,"status":"SUBMITTED","completed":false,"terminationReason":null,
        "createdAt":"2026-11-06T10:00:00+09:00"}}
        """;

    static final String MANUAL = """
        {"success":true,"data":{"applicationId":"1025","source":"MANUAL","noticeId":null,"trackId":null,
        "answers":null,"manualNotice":{"name":"제주 청년 매입임대 2차","agency":"LH","url":null},
        "status":"UNKNOWN","completed":true,"terminationReason":"NOT_SELECTED",
        "createdAt":"2026-11-06T10:00:00+09:00"}}
        """;

    static final String VALIDATION_FAILED = """
        {"success":false,"error":{"code":"VALIDATION_FAILED","message":"입력값을 확인해 주세요."}}
        """;

    static final String OPTION_NOT_AVAILABLE = """
        {"success":false,"error":{"code":"OPTION_NOT_AVAILABLE","message":"공고 정정으로 없어진 선택지입니다."}}
        """;

    static final String SUCCESS = """
        {"success":true}
        """;

    static final String APPLICATION_NOT_FOUND = """
        {"success":false,"error":{"code":"APPLICATION_NOT_FOUND","message":"신청 기록이 없습니다."}}
        """;

    static final String APPLICATION_NOT_CLOSED = """
        {"success":false,"error":{"code":"APPLICATION_NOT_CLOSED","message":"종료한 기록만 지울 수 있습니다."}}
        """;

    private HousingApplicationRecordExamples() {
    }
}
