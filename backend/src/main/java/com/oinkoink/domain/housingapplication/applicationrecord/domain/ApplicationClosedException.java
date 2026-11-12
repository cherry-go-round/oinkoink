package com.oinkoink.domain.housingapplication.applicationrecord.domain;



/**
 * 종료 목록 기록의 제출 기록과 서류 체크는 바꿀 수 없다(명세 B5·B6과 서류 체크 저장의 {@code APPLICATION_CLOSED}).
 * presentation에서 409로 변환하고, 문구는 컨트롤러별 예외 핸들러가 정한다.
 */
public class ApplicationClosedException extends RuntimeException {

    public ApplicationClosedException(String applicationId) {
        super("종료한 기록입니다: " + applicationId);
    }
}
