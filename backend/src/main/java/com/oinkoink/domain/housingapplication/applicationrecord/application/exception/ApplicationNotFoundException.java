package com.oinkoink.domain.housingapplication.applicationrecord.application.exception;



/**
 * 없는 신청 기록이거나 본인 기록이 아니다(명세 B3 {@code APPLICATION_NOT_FOUND}). 남의 기록이 있다는 사실을 드러내지 않도록
 * 두 경우를 구별하지 않는다. presentation에서 404로 변환한다.
 */
public class ApplicationNotFoundException extends RuntimeException {

    public ApplicationNotFoundException(String applicationId) {
        super("신청 기록이 없습니다: " + applicationId);
    }
}
