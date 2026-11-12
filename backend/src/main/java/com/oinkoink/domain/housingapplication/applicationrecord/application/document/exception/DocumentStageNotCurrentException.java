package com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception;

/** 지금 서류 단계가 아닌 단계의 체크를 저장하려 함. 지난 단계는 읽기 전용이고 다음 단계는 그 단계가 되어야 체크한다. */
public class DocumentStageNotCurrentException extends RuntimeException {
    public DocumentStageNotCurrentException() {
        super("지금 서류 단계의 체크만 저장할 수 있습니다.");
    }
}
