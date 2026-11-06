package com.oinkoink.domain.preparation.application.exception;

public class ApplicationClosedException extends RuntimeException {
    public ApplicationClosedException() {
        super("종료한 신청 기록의 서류 체크는 바꿀 수 없습니다.");
    }
}
