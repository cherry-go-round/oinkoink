package com.oinkoink.domain.member.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.member.application.AuthService;
import com.oinkoink.domain.member.application.dto.request.CredentialSignupRequest;
import com.oinkoink.domain.member.application.dto.request.KakaoLoginRequest;
import com.oinkoink.domain.member.application.dto.request.LogoutRequest;
import com.oinkoink.domain.member.application.dto.request.PasswordLoginRequest;
import com.oinkoink.domain.member.application.dto.request.SignupRequest;
import com.oinkoink.domain.member.application.dto.request.TokenRefreshRequest;
import com.oinkoink.domain.member.application.dto.response.KakaoAuthorizeUrlResponse;
import com.oinkoink.domain.member.application.dto.response.KakaoLoginResponse;
import com.oinkoink.domain.member.application.dto.response.LoginIdAvailabilityResponse;
import com.oinkoink.domain.member.application.dto.response.TokenResponse;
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
        return ApiResponse.success(authService.kakaoLogin(request));
    }

    @Override
    public ApiResponse<KakaoLoginResponse> passwordLogin(PasswordLoginRequest request) {
        return ApiResponse.success(authService.passwordLogin(request));
    }

    @Override
    public ApiResponse<TokenResponse> signup(SignupRequest request) {
        return ApiResponse.success(authService.signup(request));
    }

    @Override
    public ApiResponse<TokenResponse> register(CredentialSignupRequest request) {
        return ApiResponse.success(authService.register(request));
    }

    @Override
    public ApiResponse<LoginIdAvailabilityResponse> checkLoginIdAvailable(String loginId) {
        return ApiResponse.success(authService.checkLoginIdAvailability(loginId));
    }

    @Override
    public ApiResponse<TokenResponse> refresh(TokenRefreshRequest request) {
        return ApiResponse.success(authService.refresh(request));
    }

    @Override
    public ApiResponse<Void> logout(LogoutRequest request) {
        authService.logout(request);
        return ApiResponse.success(null);
    }
}
