package com.oinkoink.domain.housingapplication.applicationrecord.domain;

public class DocumentStageSubmittedException extends RuntimeException {
    public DocumentStageSubmittedException() {
        super("제출한 단계의 서류 체크는 바꿀 수 없습니다.");
    }
}
