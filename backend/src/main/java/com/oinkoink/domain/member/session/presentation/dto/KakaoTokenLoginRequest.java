package com.oinkoink.domain.member.session.presentation.dto;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotBlank;

/**
 * 카카오 앱 SDK 로그인 요청(S15P31A303-575). 앱이 카카오톡·카카오계정 로그인으로 받은 액세스 토큰을 보낸다.
 *
 * @param accessToken 카카오 SDK가 발급한 액세스 토큰(필수). 저장하거나 로그에 남기지 않는다
 * @param deviceId 기기 식별값(선택). Refresh 토큰을 기기별로 구분하는 데 참고한다
 */
public record KakaoTokenLoginRequest(
    @NotBlank String accessToken,
    @Nullable String deviceId) {

    /** 카카오 액세스 토큰이 로그·예외 메시지에 찍히지 않게 가린다 */
    @Override
    public String toString() {
        return "KakaoTokenLoginRequest[accessToken=***, deviceId=" + deviceId + "]";
    }
}
