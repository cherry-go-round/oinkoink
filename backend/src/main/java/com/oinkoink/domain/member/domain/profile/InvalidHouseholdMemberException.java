package com.oinkoink.domain.member.domain.profile;

/**
 * 받을 수 없는 세대원 카드·자녀 추가 입력(A24·A25·A27). presentation에서 400 {@code VALIDATION_FAILED}로 바꾼다.
 */
public class InvalidHouseholdMemberException extends RuntimeException {

    public InvalidHouseholdMemberException(String message) {
        super(message);
    }
}
