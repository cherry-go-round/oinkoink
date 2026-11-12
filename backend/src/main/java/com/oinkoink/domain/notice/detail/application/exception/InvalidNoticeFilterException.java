package com.oinkoink.domain.notice.detail.application.exception;


public class InvalidNoticeFilterException extends RuntimeException {

    public InvalidNoticeFilterException() {
        super("공고 검색 조건을 확인해 주세요.");
    }
}
