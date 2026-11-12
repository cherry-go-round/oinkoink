package com.oinkoink.domain.member.session.application.exception;



/**
 * 카카오가 인가 코드·액세스 토큰을 거부했거나(잘못됐거나 만료) 다른 앱의 토큰이다. 사용자가 다시 로그인하면 된다.
 * 401로 응답한다.
 */
public class KakaoLoginFailedException extends RuntimeException {

    public KakaoLoginFailedException() {
        super("카카오 인가 코드 또는 액세스 토큰이 유효하지 않습니다.");
    }
}
