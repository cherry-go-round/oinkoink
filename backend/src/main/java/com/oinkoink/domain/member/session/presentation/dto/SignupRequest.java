package com.oinkoink.domain.member.session.presentation.dto;

import java.util.List;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * 회원가입 요청.
 *
 * @param signupToken 카카오 로그인이 신규 사용자에게 내린 가입용 임시 토큰(필수)
 * @param agreedTermIds 동의한 약관 id 목록(필수, 예: service·privacy·sensitive). 필수 약관이 모두 있어야 가입된다
 * @param deviceId 기기 식별값(선택). Refresh 토큰을 기기별로 구분하는 데 참고한다
 */
public record SignupRequest(
    @NotBlank String signupToken,
    @NotNull List<@NotBlank String> agreedTermIds,
    @Nullable String deviceId) {
}
