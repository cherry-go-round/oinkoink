package com.oinkoink.domain.member.session.presentation.api;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.member.session.application.dto.response.KakaoAuthorizeUrlResponse;
import com.oinkoink.domain.member.session.application.dto.response.KakaoLoginResponse;
import com.oinkoink.domain.member.session.application.dto.response.LoginIdAvailabilityResponse;
import com.oinkoink.domain.member.session.application.dto.response.TokenResponse;
import com.oinkoink.domain.member.session.presentation.dto.CredentialSignupRequest;
import com.oinkoink.domain.member.session.presentation.dto.KakaoLoginRequest;
import com.oinkoink.domain.member.session.presentation.dto.KakaoTokenLoginRequest;
import com.oinkoink.domain.member.session.presentation.dto.LogoutRequest;
import com.oinkoink.domain.member.session.presentation.dto.PasswordLoginRequest;
import com.oinkoink.domain.member.session.presentation.dto.SignupRequest;
import com.oinkoink.domain.member.session.presentation.dto.TokenRefreshRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;

/**
 * 인증의 HTTP 계약·입력 검증·문서. Controller는 이 계약의 실행만 구현한다. 모든 경로는 인증 없이 열린다.
 */
@Tag(name = "인증", description = "카카오 로그인·아이디 로그인·회원가입·JWT 토큰 발급·재발급·로그아웃")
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

    @PostMapping("/api/auth/kakao/token-login")
    @Operation(summary = "카카오 앱 로그인(SDK 액세스 토큰)",
        description = "앱이 카카오 SDK(카카오톡 또는 카카오계정 로그인)로 받은 액세스 토큰으로 로그인한다. 서버는 카카오 토큰 정보로 "
            + "우리 앱에서 발급된 토큰인지 확인한다. 응답은 카카오 로그인과 같다: 신규 사용자는 status=SIGNUP_REQUIRED와 "
            + "signupToken을, 기존 회원은 status=AUTHENTICATED와 accessToken·refreshToken·onboardingCompleted를 돌려준다. "
            + "토큰이 만료·무효이거나 다른 앱의 토큰이면 401(KAKAO_LOGIN_FAILED), 카카오 장애는 503입니다. "
            + "웹은 기존 인가 코드 로그인(/api/auth/kakao/login)을 쓴다.")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401",
        description = "카카오 액세스 토큰 무효 또는 다른 앱의 토큰",
        content = @Content(mediaType = "application/json", schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    ApiResponse<KakaoLoginResponse> kakaoTokenLogin(@Valid @RequestBody KakaoTokenLoginRequest request);

    @PostMapping("/api/auth/login")
    @Operation(summary = "아이디·비밀번호 로그인",
        description = "시연용 테스트 계정의 아이디·비밀번호로 로그인한다. 성공하면 카카오 로그인의 기존 회원과 같이 "
            + "status=AUTHENTICATED와 accessToken·refreshToken·onboardingCompleted를 돌려준다. "
            + "아이디가 없거나 비밀번호가 틀리면 어느 쪽인지 구분하지 않고 401(LOGIN_FAILED)입니다. 아이디로 가입하는 API는 없다.")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401",
        description = "아이디 또는 비밀번호 불일치",
        content = @Content(mediaType = "application/json", schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    ApiResponse<KakaoLoginResponse> passwordLogin(@Valid @RequestBody PasswordLoginRequest request);

    @PostMapping("/api/auth/signup")
    @Operation(summary = "회원가입",
        description = "카카오 로그인이 내린 가입용 임시 토큰과 동의한 약관 id(service·privacy·sensitive)로 회원을 만들고 "
            + "accessToken·refreshToken을 돌려준다. 가입 직후에는 온보딩 미완료다. 약관 버전·동의 시각은 서버가 정해 저장한다. "
            + "필수 약관이 빠지면 400(REQUIRED_TERMS_NOT_AGREED), 모르는 약관 id는 400(VALIDATION_FAILED), "
            + "가입용 토큰이 없거나 만료·위조되었으면 401(SIGNUP_TOKEN_INVALID)입니다. "
            + "같은 카카오 계정이 이미 가입되어 있으면 새로 만들지 않고 그 회원의 토큰을 돌려준다(동의 내역은 그대로).")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400",
        description = "필수 약관 미동의·모르는 약관 id",
        content = @Content(mediaType = "application/json", schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401",
        description = "가입용 토큰 무효·만료",
        content = @Content(mediaType = "application/json", schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    ApiResponse<TokenResponse> signup(@Valid @RequestBody SignupRequest request);

    @PostMapping("/api/auth/register")
    @Operation(summary = "아이디 회원가입",
        description = "아이디·비밀번호와 동의한 약관 id(service·privacy·sensitive)로 회원을 만들고 accessToken·refreshToken을 "
            + "돌려준다. 가입 직후에는 온보딩 미완료다. 약관 버전·동의 시각은 서버가 정해 저장한다. "
            + "아이디가 이미 쓰이면 409(LOGIN_ID_DUPLICATED), 아이디·비밀번호 형식이 틀리거나 비밀번호가 아이디와 같으면 "
            + "400(VALIDATION_FAILED), 필수 약관이 빠지면 400(REQUIRED_TERMS_NOT_AGREED), 모르는 약관 id는 "
            + "400(VALIDATION_FAILED)입니다.")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400",
        description = "형식 오류·비밀번호와 아이디 동일·필수 약관 미동의·모르는 약관 id",
        content = @Content(mediaType = "application/json", schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "409",
        description = "아이디 중복",
        content = @Content(mediaType = "application/json", schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    ApiResponse<TokenResponse> register(@Valid @RequestBody CredentialSignupRequest request);

    @GetMapping("/api/auth/login-id/available")
    @Operation(summary = "아이디 중복확인",
        description = "아이디를 가입에 쓸 수 있는지 확인한다. 입력 중 안내용이며 가입 때 서버가 다시 검사한다. "
            + "available이 true면 사용 가능, false면 이미 쓰이는 아이디다. 아이디 형식이 올바르지 않으면 400(VALIDATION_FAILED)입니다.")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400",
        description = "아이디 형식 오류",
        content = @Content(mediaType = "application/json", schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    ApiResponse<LoginIdAvailabilityResponse> checkLoginIdAvailable(
        @RequestParam @Pattern(regexp = CredentialSignupRequest.LOGIN_ID_PATTERN,
            message = "아이디 형식이 올바르지 않습니다.") String loginId);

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
