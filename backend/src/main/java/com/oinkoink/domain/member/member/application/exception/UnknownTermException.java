package com.oinkoink.domain.member.member.application.exception;



/**
 * 가입 요청에 서버가 모르는 약관 id가 있다. 입력 오류(400)로 응답한다.
 */
public class UnknownTermException extends RuntimeException {

    public UnknownTermException(String termId) {
        super("알 수 없는 약관 id입니다: " + termId);
    }
}
