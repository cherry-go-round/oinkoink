package com.oinkoink.domain.judgment.assessment.presentation.api;



/**
 * 공고 판정 조회·실행(A1·A2) 문서의 JSON 예시. 값은 제주 청년매입 개발 샘플이다.
 */
final class NoticeAssessmentExamples {

    static final String JUDGED = """
        {"success":true,"data":{"assessmentState":"JUDGED","freshness":"CURRENT","retryAfterSeconds":null,
        "failureReason":null,"defaultTrack":{"trackId":"AT-M08-youth-general","source":"FIRST_MATCH"},
        "tracks":[{"trackId":"AT-M08-youth-general","applicantType":"YOUTH","supplyClass":"GENERAL",
        "idStatus":"MATCH","result":"ELIGIBLE","rank":{"state":"RANKED","value":3},
        "allocation":{"targetKind":"HOUSE","targetCount":12,"units":23},"eligibleUnitCount":1,
        "totalUnitCount":1,"isMyTrack":false,"assessmentId":"1024:AT-M08-youth-general",
        "trackResult":{"applyUnit":"HOUSE","autoTransferTrackId":null,"blockingConditions":[],
        "linkAction":null}}]}}
        """;

    static final String NOT_EVALUATED = """
        {"success":true,"data":{"assessmentState":"NOT_EVALUATED","freshness":"CURRENT",
        "retryAfterSeconds":null,"failureReason":null,"defaultTrack":null,"tracks":[]}}
        """;

    static final String UPDATING = """
        {"success":true,"data":{"assessmentState":"UPDATING","freshness":"CURRENT","retryAfterSeconds":30,
        "failureReason":null,"defaultTrack":null,"tracks":[]}}
        """;

    static final String ANALYSIS_FAILED = """
        {"success":true,"data":{"assessmentState":"FAILED","freshness":"CURRENT","retryAfterSeconds":null,
        "failureReason":"ANALYSIS_FAILED","defaultTrack":null,"tracks":[]}}
        """;

    static final String ASSESSMENT_NOT_FOUND = """
        {"success":false,"error":{"code":"ASSESSMENT_NOT_FOUND",
        "message":"지금 기준 판정 결과가 없습니다. 판정을 실행해 주세요."}}
        """;

    static final String NOTICE_NOT_FOUND = """
        {"success":false,"error":{"code":"NOTICE_NOT_FOUND","message":"공고가 없습니다."}}
        """;

    static final String MY_TRACK = """
        {"success":true,"data":{"trackId":"AT-M08-youth-general","isMyTrack":true}}
        """;

    static final String TRACK_NOT_FOUND = """
        {"success":false,"error":{"code":"NOTICE_NOT_FOUND","message":"공고에 없는 신청 구분입니다."}}
        """;

    static final String TRACK_NOT_AVAILABLE = """
        {"success":false,"error":{"code":"TRACK_NOT_AVAILABLE","message":"공고 정정으로 없어진 신청 구분입니다."}}
        """;

    static final String UNAUTHORIZED = """
        {"success":false,"error":{"code":"UNAUTHORIZED","message":"로그인이 필요합니다."}}
        """;

    private NoticeAssessmentExamples() {
    }
}
