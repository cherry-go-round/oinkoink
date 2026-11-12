package com.oinkoink.domain.member.session.presentation.dto;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotBlank;

/**
 * 카카오 로그인 요청.
 *
 * @param authorizationCode 카카오 인가 코드(필수)
 * @param redirectUri 인가 요청에 쓴 redirect URI(선택). 생략하면 서버 설정값을 쓴다. 보내면 카카오 앱 설정과 같아야 한다
 * @param deviceId 기기 식별값(선택). Refresh 토큰을 기기별로 구분하는 데 참고한다
 */
public record KakaoLoginRequest(
    @NotBlank String authorizationCode,
    @Nullable String redirectUri,
    @Nullable String deviceId) {
}
