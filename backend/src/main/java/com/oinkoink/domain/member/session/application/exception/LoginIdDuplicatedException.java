package com.oinkoink.domain.member.session.application.exception;



/**
 * 이미 사용 중인 아이디로 회원가입을 시도했다(-470). presentation에서 409(LOGIN_ID_DUPLICATED)로 변환한다.
 */
public class LoginIdDuplicatedException extends RuntimeException {

    public LoginIdDuplicatedException() {
        super("이미 사용 중인 아이디입니다.");
    }
}
