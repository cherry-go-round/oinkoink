package com.oinkoink.domain.housingapplication.applicationrecord.presentation.api;



/**
 * 신청 기록 입력 정보(B9) 문서의 JSON 예시. 값은 제주 청년매입 개발 샘플이다(선정순위 선택지는 일부만).
 */
public final class HousingApplicationFormExamples {

    static final String FORM = """
        {"success":true,"data":{"notice":{"noticeId":"N-M08",
        "title":"제주지역본부 청년 매입임대주택 예비입주자 모집공고","agency":"LH",
        "region":{"nationwide":false,"first":{"province":"제주","district":"제주시"},"otherCount":0},
        "noticeDate":"2026-10-02"},"statusFlow":"STANDARD",
        "tracks":[{"trackId":"AT-M08-youth-general","applicantType":"YOUTH","supplyClass":"GENERAL"}],
        "fields":{"applicantType":{"inputMode":"HIDDEN","suggested":null,"suggestedBasis":null},
        "supplyClass":{"inputMode":"HIDDEN","suggested":null,"suggestedBasis":null},
        "priorityCategory":{"inputMode":"SELECT","suggested":null,"suggestedBasis":null}},
        "priorityCategoryOptions":[{"optionId":"AT-M08-youth-general:R-M08-05",
        "trackId":"AT-M08-youth-general","rank":1,"conditionId":"R-M08-05","itemCode":"WELFARE_BASIC",
        "sourceLabel":"생계·의료·주거급여 수급자 가구","regionLabel":null,"subjectLabel":"1순위 수급자 가구"}]}}
        """;

    public static final String NOTICE_NOT_FOUND = """
        {"success":false,"error":{"code":"NOTICE_NOT_FOUND","message":"공고가 없습니다."}}
        """;

    public static final String UNAUTHORIZED = """
        {"success":false,"error":{"code":"UNAUTHORIZED","message":"로그인이 필요합니다."}}
        """;

    private HousingApplicationFormExamples() {
    }
}
