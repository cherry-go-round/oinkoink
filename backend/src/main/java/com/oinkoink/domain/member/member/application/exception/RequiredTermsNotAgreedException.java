package com.oinkoink.domain.member.member.application.exception;

import java.util.List;

import com.oinkoink.domain.member.member.domain.TermType;

/**
 * 가입 요청에 필수 약관 동의가 빠졌다. 회원을 만들지 않고 400으로 응답한다.
 */
public class RequiredTermsNotAgreedException extends RuntimeException {

    public RequiredTermsNotAgreedException(List<TermType> missingTerms) {
        super("필수 약관에 동의하지 않았습니다: " + missingTerms);
    }
}
