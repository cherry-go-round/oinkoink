package com.oinkoink.domain.member.profile.application.exception;



/**
 * 온보딩 인원으로 만든 세대원 카드는 지울 수 없다(명세 A26 {@code MEMBER_NOT_DELETABLE}). presentation에서 409로 변환한다.
 */
public class HouseholdMemberNotDeletableException extends RuntimeException {

    public HouseholdMemberNotDeletableException() {
        super("온보딩에서 입력한 세대원은 내 정보에서 인원을 바꿔 주세요.");
    }
}
