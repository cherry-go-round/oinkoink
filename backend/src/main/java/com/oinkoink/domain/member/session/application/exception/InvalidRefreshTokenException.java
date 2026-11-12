package com.oinkoink.domain.member.session.application.exception;



/**
 * 제시한 Refresh 토큰이 없거나 만료·폐기되었다(로그아웃 후 재발급 시도 포함). 401로 응답한다.
 */
public class InvalidRefreshTokenException extends RuntimeException {

    public InvalidRefreshTokenException() {
        super("Refresh 토큰이 유효하지 않습니다.");
    }
}
