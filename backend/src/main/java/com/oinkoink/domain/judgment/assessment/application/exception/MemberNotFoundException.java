package com.oinkoink.domain.judgment.assessment.application.exception;



/**
 * 토큰은 유효하지만 회원 행이 없다(탈퇴 직후 등, A6 -358). 저장할 곳이 없으므로 presentation에서 401로 변환한다.
 */
public class MemberNotFoundException extends RuntimeException {

    public MemberNotFoundException(long memberId) {
        super("회원이 없습니다: " + memberId);
    }

}
