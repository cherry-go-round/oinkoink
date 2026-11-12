package com.oinkoink.domain.member.session.application.exception;



/**
 * 카카오 인증 서버에 닿지 못했거나 오류를 받았다(일시적 장애). 503으로 응답한다.
 */
public class AuthProviderUnavailableException extends RuntimeException {

    public AuthProviderUnavailableException() {
        super("카카오 인증 서버에 연결할 수 없습니다.");
    }
}
