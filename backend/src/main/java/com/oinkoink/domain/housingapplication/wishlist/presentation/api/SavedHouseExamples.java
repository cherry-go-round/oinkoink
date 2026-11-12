package com.oinkoink.domain.housingapplication.wishlist.presentation.api;

/**
 * 저장한 주택(F4~F6) 문서의 JSON 예시. 값은 개발 DB의 2026년 2차 SH 행복주택(N-SH428, 11/10) 값이다. 접수 일정이 보이도록
 * {@code asOf}는 접수 마감(9/11) 전으로 두었다.
 */
final class SavedHouseExamples {

    static final String SAVED = """
        {"success":true,"data":{"noticeId":"N-SH428","recruitUnitId":"RU-c8036b71-B08-2-12","houseType":"29"}}
        """;

    static final String CLEARED = """
        {"success":true}
        """;

    static final String SAVED_HOUSES = """
        {"success":true,"data":{"asOf":"2026-09-01T09:00:00+09:00","items":[
        {"noticeId":"N-SH428","agency":"SH","noticeTitle":"2026년 2차 행복주택 입주자 모집공고 (2026. 8. 28. 공고)",
        "corrected":false,"recruitUnitId":"RU-c8036b71-B08-2-12","houseType":"29",
        "savedAt":"2026-08-31T21:10:00+09:00",
        "nextSchedule":{"event":"APPLY","point":"END","sourceLabel":"신청 접수 인터넷","dateStatus":"FIXED",
        "date":"2026-09-11","time":null}}]}}
        """;

    static final String HOUSE_NOT_LIKED = """
        {"success":false,"error":{"code":"HOUSE_NOT_LIKED","message":"찜한 주택만 저장할 수 있습니다."}}
        """;

    private SavedHouseExamples() {
    }
}
