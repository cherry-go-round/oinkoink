package com.oinkoink.domain.member.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.member.application.AuthService;
import com.oinkoink.domain.member.application.dto.response.KakaoAuthorizeUrlResponse;
import com.oinkoink.domain.member.application.dto.response.KakaoLoginResponse;
import com.oinkoink.domain.member.application.dto.response.LoginIdAvailabilityResponse;
import com.oinkoink.domain.member.application.dto.response.TokenResponse;
import com.oinkoink.domain.member.presentation.api.AuthApi;
import com.oinkoink.domain.member.presentation.dto.CredentialSignupRequest;
import com.oinkoink.domain.member.presentation.dto.KakaoLoginRequest;
import com.oinkoink.domain.member.presentation.dto.KakaoTokenLoginRequest;
import com.oinkoink.domain.member.presentation.dto.LogoutRequest;
import com.oinkoink.domain.member.presentation.dto.PasswordLoginRequest;
import com.oinkoink.domain.member.presentation.dto.SignupRequest;
import com.oinkoink.domain.member.presentation.dto.TokenRefreshRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 인증 API의 실행. HTTP 계약과 문서는 {@link AuthApi}에서 관리한다.
 */
@RestController
public class AuthController implements AuthApi {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @Override
    public ApiResponse<KakaoAuthorizeUrlResponse> getKakaoAuthorizeUrl() {
        return ApiResponse.success(authService.getKakaoAuthorizeUrl());
    }

    @Override
    public ApiResponse<KakaoLoginResponse> kakaoLogin(KakaoLoginRequest request) {
        return ApiResponse.success(
            authService.kakaoLogin(request.authorizationCode(), request.redirectUri(), request.deviceId()));
    }

    @Override
    public ApiResponse<KakaoLoginResponse> kakaoTokenLogin(KakaoTokenLoginRequest request) {
        return ApiResponse.success(authService.kakaoTokenLogin(request.accessToken(), request.deviceId()));
    }

    @Override
    public ApiResponse<KakaoLoginResponse> passwordLogin(PasswordLoginRequest request) {
        return ApiResponse.success(
            authService.passwordLogin(request.loginId(), request.password(), request.deviceId()));
    }

    @Override
    public ApiResponse<TokenResponse> signup(SignupRequest request) {
        return ApiResponse.success(
            authService.signup(request.signupToken(), request.agreedTermIds(), request.deviceId()));
    }

    @Override
    public ApiResponse<TokenResponse> register(CredentialSignupRequest request) {
        return ApiResponse.success(authService.register(
            request.loginId(), request.password(), request.agreedTermIds(), request.deviceId()));
    }

    @Override
    public ApiResponse<LoginIdAvailabilityResponse> checkLoginIdAvailable(String loginId) {
        return ApiResponse.success(authService.checkLoginIdAvailability(loginId));
    }

    @Override
    public ApiResponse<TokenResponse> refresh(TokenRefreshRequest request) {
        return ApiResponse.success(authService.refresh(request.refreshToken()));
    }

    @Override
    public ApiResponse<Void> logout(LogoutRequest request) {
        authService.logout(request.refreshToken());
        return ApiResponse.success(null);
    }
}
