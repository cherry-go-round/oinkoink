package com.oinkoink.domain.member.session.presentation.dto;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotBlank;

/**
 * 아이디·비밀번호 로그인 요청. 시연용 테스트 계정만 아이디·비밀번호를 갖는다.
 *
 * @param loginId 아이디(필수)
 * @param password 비밀번호 원문(필수). 저장하거나 로그에 남기지 않는다
 * @param deviceId 기기 식별값(선택). Refresh 토큰을 기기별로 구분하는 데 참고한다
 */
public record PasswordLoginRequest(
    @NotBlank String loginId,
    @NotBlank String password,
    @Nullable String deviceId) {

    /** 비밀번호 원문이 로그·예외 메시지에 찍히지 않게 가린다 */
    @Override
    public String toString() {
        return "PasswordLoginRequest[loginId=" + loginId + ", password=***, deviceId=" + deviceId + "]";
    }
}
