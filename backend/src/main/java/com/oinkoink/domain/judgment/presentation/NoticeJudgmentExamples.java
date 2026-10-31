package com.oinkoink.domain.judgment.presentation;

/**
 * 판정 API 문서의 JSON 예시. 실제 사용자 정보 대신 개발용 식별자를 사용한다.
 */
final class NoticeJudgmentExamples {

    static final String NOT_EVALUATED = """
        {"success":true,"data":{"noticeVersionId":"NV-M08-1",
        "judgmentStatus":"NOT_EVALUATED","failureReason":null,"notice":null,
        "unitCountLabel":null,"tracks":null,"fieldsToAsk":null,"previousResult":false,
        "previousBasisLabel":null,"judgedAt":null,"usesApplyDate":null}}
        """;

    static final String TIMEOUT = """
        {"success":true,"data":{"noticeVersionId":"NV-M08-1",
        "judgmentStatus":"FAILED","failureReason":"TIMEOUT","notice":null,
        "unitCountLabel":null,"tracks":null,"fieldsToAsk":null,"previousResult":false,
        "previousBasisLabel":null,"judgedAt":null,"usesApplyDate":null}}
        """;

    static final String MISSING_REQUIRED_HEADER = """
        {"success":false,"error":{"code":"MISSING_REQUIRED_HEADER",
        "message":"필수 요청 헤더가 없습니다."}}
        """;

    static final String NOTICE_VERSION_NOT_FOUND = """
        {"success":false,"error":{"code":"NOTICE_VERSION_NOT_FOUND",
        "message":"공고 버전이 없습니다."}}
        """;

    static final String INTERNAL_SERVER_ERROR = """
        {"success":false,"error":{"code":"INTERNAL_SERVER_ERROR",
        "message":"서버 오류가 발생했습니다."}}
        """;

    private NoticeJudgmentExamples() {
    }
}
