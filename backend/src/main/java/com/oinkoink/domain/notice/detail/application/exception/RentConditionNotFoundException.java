package com.oinkoink.domain.notice.detail.application.exception;


/** 현재 공고·규칙 차수에 속하지 않는 임대조건 ID. */
public class RentConditionNotFoundException extends RuntimeException {

    public RentConditionNotFoundException(String id) {
        super("임대조건이 없습니다: " + id);
    }
}
