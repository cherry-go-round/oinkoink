package com.oinkoink.domain.notice.detail.presentation.api;


/**
 * 공고 상세(A14~A17) 문서의 JSON 예시. 값은 샘플 추출 JSON(제주 청년매입·SH 행복주택)을 줄인 것이다.
 */
final class NoticeDetailExamples {

    static final String SUMMARY = """
        {"success":true,"data":{"asOf":"2026-10-12T09:00:00+09:00","noticeId":"N-M08","noticeDate":"2026-10-02",
        "title":"[제주지역본부-제주시] 청년 매입임대주택 예비입주자 모집 공고","agency":"LH",
        "displayType":"PURCHASE","supplyTypeName":"청년 매입임대","supplyFrame":"UNIT","totalUnits":23,
        "receipt":{"status":"UPCOMING","dateStatus":"FIXED","start":{"date":"2026-10-14","time":"10:00"},
        "end":{"date":"2026-10-15","time":"16:00"},"rolling":false,"rounds":[]},"canceled":false,
        "corrected":false,"bookmarked":false,"applyUrl":"https://apply.lh.or.kr/...","noticeFileId":"DOC-b40127b8ea0f0d07"}}
        """;

    static final String RECRUIT_UNITS = """
        {"success":true,"data":{"noticeId":"N-SH428","supplyFrame":"COMPLEX","trackId":null,"totalUnitCount":2,
        "units":[{"recruitUnitId":"RU-SH428-gangdong-11","recruitGroup":null,"unitKind":"COMPLEX",
        "name":"강동리엔파크 11단지","regionLabel":"서울특별시 강동구","houseCount":9,"houseTypes":["29S"],"houseTypeKeys":{},
        "areaRange":null,
        "depositRange":{"min":84960000,"max":84960000},"monthlyRentRange":{"min":340000,"max":340000},
        "rentStatus":"PRESENT","rentConditional":true,"houseListPublic":null,"supportLimitMax":null}]}}
        """;

    static final String SCHEDULE = """
        {"success":true,"data":{"asOf":"2026-10-12T09:00:00+09:00","noticeId":"N-M08","events":[
        {"event":"APPLY","sourceLabel":"청약신청 10.14(수) ~ 10.15(목) 10:00~16:00","trackId":null,
        "recruitGroup":null,"dateStatus":"FIXED","start":{"date":"2026-10-14","time":"10:00"},
        "end":{"date":"2026-10-15","time":"16:00"},"timeQualifier":null,"sourceText":null,"condition":null,
        "appliesIf":[{"key":"CHANNEL","values":["ONLINE"]},{"key":"RANK","values":["1"]}]},
        {"event":"CONTRACT","sourceLabel":"계약체결 개별 안내","trackId":null,"recruitGroup":null,
        "dateStatus":"INDIVIDUAL_NOTICE","start":null,"end":null,"timeQualifier":null,"sourceText":"개별 안내",
        "condition":null,"appliesIf":[]}]}}
        """;

    static final String RENT_CONDITIONS = """
        {"success":true,"data":{"noticeId":"N-SH428","noticeDate":"2026-08-28",
        "recruitUnitId":"RU-SH428-gangdong-11","trackId":null,"supplyFrame":"COMPLEX","rows":[
        {"rentConditionId":"RC-SH428-02","attachKind":"HOUSE_TYPE","houseType":"29","houseTypeKey":null,"house":null,
        "trackId":null,
        "condition":{"key":"INCOME=PRESENT","appliesToMe":null,"missingFields":[]},
        "rentStructure":"DEPOSIT_MONTHLY","valueStatus":"PRESENT","exclusiveAreaM2":null,"deposit":84960000,
        "monthlyRent":340000,"depositBreakdown":{"downPayment":16992000,"balance":67968000},"maxConversion":null,
        "installmentInitial":null,"marketRateRatio":null,"leaseTerm":null,"units":null,
        "amountBasisDate":"2026-08-28","amountBasisNote":"청년 소득있음","conversionAvailable":false,
        "evidenceCount":1}],"lookupTables":[]}}
        """;

    static final String SELECTION_METHODS = """
        {"success":true,"data":{"noticeId":"N-M08","noticeDate":"2026-10-02","tracks":[
        {"trackId":"AT-M08-youth-general","stepCodes":["RANK","POINTS","LOTTERY"],"rankLevels":[
        {"rank":1,"labels":["생계·의료·주거급여 수급자 가구(…)","본인이 한부모가족 지원대상자(…)","차상위계층 가구(…)"]},
        {"rank":2,"labels":["본인과 부모의 월평균소득 100% 이하, 자산 국민임대 기준(…)"]}],
        "tieBreakerSourceText":"동일 점수면 배점 ①~⑤ 순서로 점수가 높은 순, 그래도 같으면 추첨","priorityRatio":null,
        "shortfallTransferTrackId":null,"waitlistValidity":null,"evidenceCount":3}]}}
        """;

    static final String COMPLEXES = """
        {"success":true,"data":{"noticeId":"N-LH-2015122300020987","complexes":[{"name":"인천논현3단지",
        "address":"인천광역시 남동구 논현로 45","latitude":37.4007,"longitude":126.7246,"householdCount":1094,
        "moveInMonth":"2006.04","nearby":{"radiusM":1000,"categories":[{"code":"SW8","label":"지하철역","radiusM":null,
        "count":1,"places":[{"name":"논현역 수인분당선","distanceM":246,"latitude":37.4009,"longitude":126.7221}]},
        {"code":"BUS","label":"버스 정류장","radiusM":500,"count":7,
        "places":[{"name":"인천논현역앞","distanceM":31,"latitude":37.4003,"longitude":126.7249}]}]},
        "photo":{"fileId":"DOC-9376bc767a60d13c","label":"전경사진",
        "url":"https://oinkoink-docs.s3.ap-northeast-2.amazonaws.com/raw/...?X-Amz-Expires=300",
        "expiresAt":"2026-11-12T10:05:00+09:00"}}]}}
        """;

    static final String NOTICE_NOT_FOUND = """
        {"success":false,"error":{"code":"NOTICE_NOT_FOUND","message":"공고가 없습니다."}}
        """;

    private NoticeDetailExamples() {
    }
}
