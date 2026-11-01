package com.oinkoink.domain.member.application.dto.request;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotBlank;

/**
 * 카카오 로그인 요청.
 *
 * @param authorizationCode 카카오 인가 코드(필수)
 * @param redirectUri 인가 코드를 받은 FE의 redirect URI. 카카오 앱 설정과 같아야 한다. 없으면 생략
 * @param deviceId 기기 식별값(선택). Refresh 토큰을 기기별로 구분하는 데 참고한다
 */
public record KakaoLoginRequest(
    @NotBlank String authorizationCode,
    @Nullable String redirectUri,
    @Nullable String deviceId) {
}
