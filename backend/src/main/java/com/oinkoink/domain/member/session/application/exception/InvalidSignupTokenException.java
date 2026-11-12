package com.oinkoink.domain.member.session.application.exception;



/**
 * 가입용 임시 토큰이 없거나 만료·위조되었거나 가입용이 아니다(Access 토큰 등). 401로 응답한다.
 */
public class InvalidSignupTokenException extends RuntimeException {

    public InvalidSignupTokenException(Throwable cause) {
        super("가입용 토큰이 유효하지 않습니다.", cause);
    }
}
