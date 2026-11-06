package com.oinkoink.domain.member.application.exception;



/**
 * 카카오가 인가 코드를 거부했다(잘못됐거나 만료). 사용자가 다시 로그인하면 된다. 401로 응답한다.
 */
public class KakaoLoginFailedException extends RuntimeException {

    public KakaoLoginFailedException() {
        super("카카오 인가 코드가 유효하지 않습니다.");
    }
}
