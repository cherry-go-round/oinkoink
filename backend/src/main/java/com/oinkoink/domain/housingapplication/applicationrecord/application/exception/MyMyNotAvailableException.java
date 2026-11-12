package com.oinkoink.domain.housingapplication.applicationrecord.application.exception;

public class MyMyNotAvailableException extends RuntimeException {
    public MyMyNotAvailableException() {
        super("MyMy로 대체할 수 없는 서류입니다.");
    }
}
