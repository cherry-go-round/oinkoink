package com.oinkoink.domain.housingapplication.wishlist.presentation.api;

/**
 * 공고별 찜(F1~F3) 문서의 JSON 예시. 값은 개발 DB의 2026년 2차 SH 행복주택(N-SH428, 11/10) 청년 일반공급 값이다. SH 공고라
 * 단지 칸({@code complex}, -608)은 null이다.
 */
final class HouseLikeExamples {

    static final String LIKES = """
        {"success":true,"data":{"noticeId":"N-SH428","trackId":"AT-SH428-1-youth-general","likeCount":2,"likes":[
        {"recruitUnitId":"RU-c8036b71-B08-2-12","houseType":"29","name":"방화스카이포레",
        "regionLabel":"서울특별시 강서구","exclusiveAreaM2":29.09,
        "rent":{"deposit":72720000,"monthlyRent":266000},"rentRange":null,"rentConditional":false,
        "saved":false,"likedAt":"2026-11-10T10:00:00+09:00","complex":null},
        {"recruitUnitId":"RU-c8036b71-B08-5-09","houseType":"39","name":"은뜨락 (서울리츠1호)",
        "regionLabel":"서울특별시 은평구","exclusiveAreaM2":39.49,"rent":null,
        "rentRange":{"deposit":{"min":91800000,"max":97200000},"monthlyRent":{"min":367000,"max":389000}},
        "rentConditional":true,"saved":false,"likedAt":"2026-11-10T10:01:00+09:00",
        "complex":null}]}}
        """;

    static final String COUNT = """
        {"success":true,"data":{"noticeId":"N-SH428","trackId":"AT-SH428-1-youth-general","likeCount":2}}
        """;

    static final String UNAUTHORIZED = """
        {"success":false,"error":{"code":"UNAUTHORIZED","message":"로그인이 필요합니다."}}
        """;

    static final String NOTICE_NOT_FOUND = """
        {"success":false,"error":{"code":"NOTICE_NOT_FOUND","message":"공고가 없습니다."}}
        """;

    static final String HOUSE_NOT_FOUND = """
        {"success":false,"error":{"code":"HOUSE_NOT_FOUND","message":"공고에 그 주택이 없습니다."}}
        """;

    private HouseLikeExamples() {
    }
}
