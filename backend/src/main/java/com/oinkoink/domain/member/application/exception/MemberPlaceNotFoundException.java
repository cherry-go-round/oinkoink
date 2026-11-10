package com.oinkoink.domain.member.application.exception;

/**
 * 없는 장소이거나 본인 장소가 아니다(명세 U8·U9·A29 {@code PLACE_NOT_FOUND}). presentation에서 404로 변환한다.
 */
public class MemberPlaceNotFoundException extends RuntimeException {

    public MemberPlaceNotFoundException() {
        super("장소를 찾지 못했습니다.");
    }
}
