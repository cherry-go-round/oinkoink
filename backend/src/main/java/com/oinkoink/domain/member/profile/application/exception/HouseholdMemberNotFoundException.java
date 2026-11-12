package com.oinkoink.domain.member.profile.application.exception;



/**
 * 없는 세대원이거나 본인 세대원이 아니다(명세 A25·A26 {@code MEMBER_NOT_FOUND}). presentation에서 404로 변환한다.
 */
public class HouseholdMemberNotFoundException extends RuntimeException {

    public HouseholdMemberNotFoundException() {
        super("세대원을 찾지 못했습니다.");
    }
}
