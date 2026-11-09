package com.oinkoink.domain.housingapplication.application.exception;



/**
 * 종료 목록 기록의 제출 기록은 바꿀 수 없다(명세 B5·B6 {@code APPLICATION_CLOSED}). presentation에서 409로 변환한다.
 */
public class ApplicationClosedException extends RuntimeException {

    public ApplicationClosedException(String applicationId) {
        super("종료한 기록입니다: " + applicationId);
    }
}
