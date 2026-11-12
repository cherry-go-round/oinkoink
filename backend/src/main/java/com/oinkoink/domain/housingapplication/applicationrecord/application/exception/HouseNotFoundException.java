package com.oinkoink.domain.housingapplication.applicationrecord.application.exception;

/**
 * 찜하려는 주택(모집단위 × 주택형)이 공고의 지금 버전·규칙 차수에 없다(명세 F2 {@code HOUSE_NOT_FOUND}). 신청 구분을 주면 그
 * 신청 구분 배정이 없는 주택도 없는 것으로 본다. presentation에서 404로 변환한다.
 */
public class HouseNotFoundException extends RuntimeException {

    public HouseNotFoundException(String noticeId) {
        super("공고에 그 주택이 없습니다: " + noticeId);
    }
}
