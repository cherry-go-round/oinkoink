package com.oinkoink.domain.housingapplication.applicationrecord.domain;



/**
 * 진행 중 기록은 앱에서 지울 수 없다(명세 B7 {@code APPLICATION_NOT_CLOSED}). 잘못 등록했으면 종료로 바꾼 뒤 지운다.
 * presentation에서 409로 변환한다.
 */
public class ApplicationNotClosedException extends RuntimeException {

    public ApplicationNotClosedException(String applicationId) {
        super("종료 목록 기록이 아닙니다: " + applicationId);
    }
}
