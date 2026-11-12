package com.oinkoink.domain.member.session.application.exception;



/**
 * 아이디가 없거나 비밀번호가 틀렸다. 어느 쪽이 틀렸는지 구분하지 않는다. 401로 응답한다.
 */
public class PasswordLoginFailedException extends RuntimeException {

    public PasswordLoginFailedException() {
        super("아이디 또는 비밀번호가 일치하지 않습니다.");
    }
}
