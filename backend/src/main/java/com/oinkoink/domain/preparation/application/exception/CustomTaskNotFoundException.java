package com.oinkoink.domain.preparation.application.exception;

public class CustomTaskNotFoundException extends RuntimeException {
    public CustomTaskNotFoundException() {
        super("할 일이 없습니다.");
    }
}
