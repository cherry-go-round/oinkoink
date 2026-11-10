package com.oinkoink.domain.member.application.exception;

/**
 * 회원당 장소 수 상한을 넘게 추가하려 한다(명세 U7 {@code PLACE_LIMIT_EXCEEDED}). presentation에서 409로 변환한다.
 */
public class MemberPlaceLimitExceededException extends RuntimeException {

    public MemberPlaceLimitExceededException() {
        super("장소는 5개까지 저장할 수 있습니다.");
    }
}
