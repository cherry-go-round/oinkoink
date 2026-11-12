package com.oinkoink.domain.housingapplication.applicationrecord.domain;

/**
 * 신청 기록 입력이 규칙에 맞지 않는다(명세 B10·B11 {@code VALIDATION_FAILED}). 예외 메시지에 회원이 보낸 값을 담지 않는다.
 * presentation에서 400으로 변환한다.
 */
public class InvalidApplicationRecordException extends RuntimeException {

    public InvalidApplicationRecordException(String reason) {
        super(reason);
    }
}
