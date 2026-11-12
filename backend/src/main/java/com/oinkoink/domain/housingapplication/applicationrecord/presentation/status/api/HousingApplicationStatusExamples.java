package com.oinkoink.domain.housingapplication.applicationrecord.presentation.status.api;



/** 신청 상태 변경(B4)·제출 기록(B5)·제출 취소(B6) 문서의 JSON 예시. */
final class HousingApplicationStatusExamples {

    static final String SUCCESS = """
        {"success":true}
        """;

    static final String VALIDATION_FAILED = """
        {"success":false,"error":{"code":"VALIDATION_FAILED","message":"입력값을 확인해 주세요."}}
        """;

    static final String STATUS_NOT_IN_FLOW = """
        {"success":false,"error":{"code":"STATUS_NOT_IN_FLOW","message":"그 공고 절차에 없는 상태입니다."}}
        """;

    static final String APPLICATION_NOT_FOUND = """
        {"success":false,"error":{"code":"APPLICATION_NOT_FOUND","message":"신청 기록이 없습니다."}}
        """;

    static final String APPLICATION_CLOSED = """
        {"success":false,"error":{"code":"APPLICATION_CLOSED","message":"종료한 기록은 제출 기록을 바꿀 수 없습니다."}}
        """;

    private HousingApplicationStatusExamples() {
    }
}
