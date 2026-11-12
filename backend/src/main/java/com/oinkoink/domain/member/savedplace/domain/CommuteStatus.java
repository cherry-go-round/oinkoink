package com.oinkoink.domain.member.savedplace.domain;

/** 출퇴근 경로 칸 하나의 결과(명세 A29 {@code status}). 칸마다 실패할 수 있어 응답은 200으로 내린다. */
public enum CommuteStatus {

    /** 경로를 찾았다 */
    OK,
    /** 제공사가 경로가 없다고 답했다(너무 가깝거나 주변 정류장이 없음) */
    NO_ROUTE,
    /** 경로를 구하지 못했다(제공사 오류·시간 초과·하루 호출 상한·키 없음) */
    UNAVAILABLE
}
