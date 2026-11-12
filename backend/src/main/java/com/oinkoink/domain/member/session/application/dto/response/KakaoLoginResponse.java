package com.oinkoink.domain.member.session.application.dto.response;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * 카카오 로그인 응답. 상태에 따라 채워지는 필드가 다르다(없는 필드는 응답에서 생략).
 *
 * <ul>
 *     <li>{@code AUTHENTICATED}: accessToken·refreshToken·onboardingCompleted</li>
 *     <li>{@code SIGNUP_REQUIRED}: signupToken</li>
 * </ul>
 *
 * @param status 로그인 결과 상태
 * @param accessToken 기존 회원의 Access 토큰
 * @param refreshToken 기존 회원의 Refresh 토큰
 * @param onboardingCompleted 온보딩(프로필 등록) 완료 여부. FE가 Home/온보딩으로 분기한다
 * @param signupToken 신규 사용자의 가입용 임시 토큰
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record KakaoLoginResponse(
    LoginStatus status,
    @Nullable String accessToken,
    @Nullable String refreshToken,
    @Nullable Boolean onboardingCompleted,
    @Nullable String signupToken) {

    public static KakaoLoginResponse authenticated(String accessToken, String refreshToken,
        boolean onboardingCompleted) {
        return new KakaoLoginResponse(LoginStatus.AUTHENTICATED, accessToken, refreshToken, onboardingCompleted, null);
    }

    public static KakaoLoginResponse signupRequired(String signupToken) {
        return new KakaoLoginResponse(LoginStatus.SIGNUP_REQUIRED, null, null, null, signupToken);
    }
}
