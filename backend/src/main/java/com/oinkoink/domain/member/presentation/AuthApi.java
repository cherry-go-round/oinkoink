package com.oinkoink.domain.member.presentation;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.member.application.dto.request.KakaoLoginRequest;
import com.oinkoink.domain.member.application.dto.request.LogoutRequest;
import com.oinkoink.domain.member.application.dto.request.TokenRefreshRequest;
import com.oinkoink.domain.member.application.dto.response.KakaoAuthorizeUrlResponse;
import com.oinkoink.domain.member.application.dto.response.KakaoLoginResponse;
import com.oinkoink.domain.member.application.dto.response.TokenResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/**
 * 인증의 HTTP 계약·입력 검증·문서. Controller는 이 계약의 실행만 구현한다. 모든 경로는 인증 없이 열린다.
 */
@Tag(name = "인증", description = "카카오 로그인·JWT 토큰 발급·재발급·로그아웃")
public interface AuthApi {

    @GetMapping("/api/auth/kakao/authorize-url")
    @Operation(summary = "카카오 로그인 주소",
        description = "카카오 로그인(인가) 화면 주소를 돌려준다. FE는 이 주소를 열고, 카카오가 Redirect URI로 돌려준 인가 코드로 "
            + "카카오 로그인 API를 호출한다. REST API 키와 Redirect URI는 서버 설정에서만 관리한다.")
    ApiResponse<KakaoAuthorizeUrlResponse> getKakaoAuthorizeUrl();

    @PostMapping("/api/auth/kakao/login")
    @Operation(summary = "카카오 로그인",
        description = "카카오 인가 코드를 검증한다. 신규 사용자는 status=SIGNUP_REQUIRED와 가입용 임시 토큰(signupToken)을, "
            + "기존 회원은 status=AUTHENTICATED와 accessToken·refreshToken·onboardingCompleted를 돌려준다. "
            + "인가 코드가 유효하지 않으면 401(KAKAO_LOGIN_FAILED), 카카오 장애는 503입니다.")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401",
        description = "카카오 인가 코드 무효",
        content = @Content(mediaType = "application/json", schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    ApiResponse<KakaoLoginResponse> kakaoLogin(@Valid @RequestBody KakaoLoginRequest request);

    @PostMapping("/api/auth/token/refresh")
    @Operation(summary = "토큰 재발급",
        description = "Refresh 토큰으로 Access·Refresh 토큰을 재발급한다(회전). 이전 Refresh 토큰은 폐기된다. "
            + "토큰이 없거나 만료·폐기되었으면 401(REFRESH_TOKEN_INVALID)입니다.")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401",
        description = "Refresh 토큰 무효·만료·폐기",
        content = @Content(mediaType = "application/json", schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    ApiResponse<TokenResponse> refresh(@Valid @RequestBody TokenRefreshRequest request);

    @PostMapping("/api/auth/logout")
    @Operation(summary = "로그아웃",
        description = "제시한 Refresh 토큰(해당 기기)을 폐기한다. 다른 기기의 토큰은 유지된다. 이미 없거나 폐기된 토큰이어도 성공한다.")
    ApiResponse<Void> logout(@Valid @RequestBody LogoutRequest request);
}
