package com.oinkoink.domain.housingapplication.applicationrecord.application.exception;

public class DocumentRequirementNotFoundException extends RuntimeException {
    public DocumentRequirementNotFoundException() {
        super("서류 요건이 없습니다.");
    }
}
