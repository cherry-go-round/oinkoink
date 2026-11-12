package com.oinkoink.domain.member.savedplace.infrastructure.client;

/** 카카오 로컬 검색을 하지 못했다(키 없음·카카오 오류·시간 초과, -627). 서비스가 업무 예외로 바꾼다. */
public class KakaoLocalException extends RuntimeException {

    public KakaoLocalException(String message) {
        super(message);
    }

    public KakaoLocalException(String message, Throwable cause) {
        super(message, cause);
    }
}
