package com.oinkoink.domain.member.session.presentation;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.member.member.application.exception.RequiredTermsNotAgreedException;
import com.oinkoink.domain.member.member.application.exception.UnknownTermException;
import com.oinkoink.domain.member.member.domain.TermType;
import com.oinkoink.domain.member.session.application.AuthService;
import com.oinkoink.domain.member.session.application.dto.response.KakaoAuthorizeUrlResponse;
import com.oinkoink.domain.member.session.application.dto.response.KakaoLoginResponse;
import com.oinkoink.domain.member.session.application.dto.response.TokenResponse;
import com.oinkoink.domain.member.session.application.exception.InvalidRefreshTokenException;
import com.oinkoink.domain.member.session.application.exception.InvalidSignupTokenException;
import com.oinkoink.domain.member.session.application.exception.KakaoLoginFailedException;
import com.oinkoink.domain.member.session.application.exception.PasswordLoginFailedException;

/**
 * 인증 API의 주소·요청 검증·응답 JSON과 업무 예외 매핑을 본다. Security 필터는 끄고 컨트롤러 계약만 본다.
 */
@WebMvcTest(AuthController.class)
@AutoConfigureMockMvc(addFilters = false)
class AuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AuthService authService;

    @Test
    void authorizeUrlIsWrappedInSuccessResponse() throws Exception {
        when(authService.getKakaoAuthorizeUrl())
            .thenReturn(new KakaoAuthorizeUrlResponse("https://kauth.example.test/oauth/authorize?client_id=k"));

        mockMvc.perform(get("/api/auth/kakao/authorize-url"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data.url").value("https://kauth.example.test/oauth/authorize?client_id=k"));
    }

    @Test
    void existingUserLoginReturnsTokens() throws Exception {
        when(authService.kakaoLogin(any(), any(), any()))
            .thenReturn(KakaoLoginResponse.authenticated("access-1", "refresh-1", false));

        mockMvc.perform(post("/api/auth/kakao/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"authorizationCode\":\"code\",\"deviceId\":\"d1\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data.status").value("AUTHENTICATED"))
            .andExpect(jsonPath("$.data.accessToken").value("access-1"))
            .andExpect(jsonPath("$.data.refreshToken").value("refresh-1"))
            .andExpect(jsonPath("$.data.onboardingCompleted").value(false))
            .andExpect(jsonPath("$.data.signupToken").doesNotExist());
    }

    @Test
    void newUserLoginReturnsSignupToken() throws Exception {
        when(authService.kakaoLogin(any(), any(), any())).thenReturn(KakaoLoginResponse.signupRequired("signup-1"));

        mockMvc.perform(post("/api/auth/kakao/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"authorizationCode\":\"code\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("SIGNUP_REQUIRED"))
            .andExpect(jsonPath("$.data.signupToken").value("signup-1"))
            .andExpect(jsonPath("$.data.accessToken").doesNotExist());
    }

    @Test
    void signupReturnsTokens() throws Exception {
        when(authService.signup(any(), any(), any())).thenReturn(new TokenResponse("access-1", "refresh-1"));

        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"signupToken\":\"signup-1\",\"agreedTermIds\":[\"service\",\"privacy\",\"sensitive\"]}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data.accessToken").value("access-1"))
            .andExpect(jsonPath("$.data.refreshToken").value("refresh-1"));
    }

    @Test
    void signupWithoutTermListIsValidationError() throws Exception {
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"signupToken\":\"signup-1\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
            .andExpect(jsonPath("$.error.errors[0].field").value("agreedTermIds"));
    }

    @Test
    void signupMissingRequiredTermIsBadRequest() throws Exception {
        when(authService.signup(any(), any(), any()))
            .thenThrow(new RequiredTermsNotAgreedException(List.of(TermType.SENSITIVE)));

        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"signupToken\":\"signup-1\",\"agreedTermIds\":[\"service\",\"privacy\"]}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("REQUIRED_TERMS_NOT_AGREED"));
    }

    @Test
    void signupUnknownTermIsValidationError() throws Exception {
        when(authService.signup(any(), any(), any())).thenThrow(new UnknownTermException("marketing"));

        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"signupToken\":\"signup-1\",\"agreedTermIds\":[\"marketing\"]}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void signupWithInvalidTokenIsUnauthorized() throws Exception {
        when(authService.signup(any(), any(), any()))
            .thenThrow(new InvalidSignupTokenException(new RuntimeException("만료")));

        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"signupToken\":\"expired\",\"agreedTermIds\":[\"service\",\"privacy\",\"sensitive\"]}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error.code").value("SIGNUP_TOKEN_INVALID"));
    }

    @Test
    void blankAuthorizationCodeIsValidationError() throws Exception {
        mockMvc.perform(post("/api/auth/kakao/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"authorizationCode\":\"\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
            .andExpect(jsonPath("$.error.errors[0].field").value("authorizationCode"));
    }

    @Test
    void passwordLoginReturnsTokens() throws Exception {
        when(authService.passwordLogin(any(), any(), any()))
            .thenReturn(KakaoLoginResponse.authenticated("access-1", "refresh-1", false));

        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"loginId\":\"qx001\",\"password\":\"pw\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("AUTHENTICATED"))
            .andExpect(jsonPath("$.data.accessToken").value("access-1"))
            .andExpect(jsonPath("$.data.refreshToken").value("refresh-1"))
            .andExpect(jsonPath("$.data.onboardingCompleted").value(false));
    }

    @Test
    void passwordLoginWithoutPasswordIsValidationError() throws Exception {
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"loginId\":\"qx001\",\"password\":\" \"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
            .andExpect(jsonPath("$.error.errors[0].field").value("password"));
    }

    @Test
    void passwordLoginFailureIsUnauthorized() throws Exception {
        when(authService.passwordLogin(any(), any(), any())).thenThrow(new PasswordLoginFailedException());

        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"loginId\":\"qx001\",\"password\":\"wrong\"}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("LOGIN_FAILED"))
            .andExpect(jsonPath("$.data").doesNotExist());
    }

    @Test
    void kakaoTokenLoginReturnsTokens() throws Exception {
        when(authService.kakaoTokenLogin("sdk-token", "d1"))
            .thenReturn(KakaoLoginResponse.authenticated("access-1", "refresh-1", true));

        mockMvc.perform(post("/api/auth/kakao/token-login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"accessToken\":\"sdk-token\",\"deviceId\":\"d1\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data.status").value("AUTHENTICATED"))
            .andExpect(jsonPath("$.data.accessToken").value("access-1"))
            .andExpect(jsonPath("$.data.refreshToken").value("refresh-1"))
            .andExpect(jsonPath("$.data.onboardingCompleted").value(true));
    }

    @Test
    void kakaoTokenLoginNewUserReturnsSignupToken() throws Exception {
        when(authService.kakaoTokenLogin("sdk-token", null)).thenReturn(KakaoLoginResponse.signupRequired("signup-1"));

        mockMvc.perform(post("/api/auth/kakao/token-login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"accessToken\":\"sdk-token\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("SIGNUP_REQUIRED"))
            .andExpect(jsonPath("$.data.signupToken").value("signup-1"))
            .andExpect(jsonPath("$.data.accessToken").doesNotExist());
    }

    @Test
    void blankKakaoAccessTokenIsValidationError() throws Exception {
        mockMvc.perform(post("/api/auth/kakao/token-login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"accessToken\":\"\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
            .andExpect(jsonPath("$.error.errors[0].field").value("accessToken"));
    }

    @Test
    void kakaoTokenLoginFailureIsUnauthorized() throws Exception {
        when(authService.kakaoTokenLogin(any(), any())).thenThrow(new KakaoLoginFailedException());

        mockMvc.perform(post("/api/auth/kakao/token-login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"accessToken\":\"other-app-token\"}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("KAKAO_LOGIN_FAILED"));
    }

    @Test
    void kakaoLoginFailureIsUnauthorized() throws Exception {
        when(authService.kakaoLogin(any(), any(), any())).thenThrow(new KakaoLoginFailedException());

        mockMvc.perform(post("/api/auth/kakao/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"authorizationCode\":\"bad\"}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("KAKAO_LOGIN_FAILED"))
            .andExpect(jsonPath("$.data").doesNotExist());
    }

    @Test
    void refreshReturnsNewTokens() throws Exception {
        when(authService.refresh(any())).thenReturn(new TokenResponse("access-2", "refresh-2"));

        mockMvc.perform(post("/api/auth/token/refresh").contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"refresh-1\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.accessToken").value("access-2"))
            .andExpect(jsonPath("$.data.refreshToken").value("refresh-2"));
    }

    @Test
    void refreshWithInvalidTokenIsUnauthorized() throws Exception {
        when(authService.refresh(any())).thenThrow(new InvalidRefreshTokenException());

        mockMvc.perform(post("/api/auth/token/refresh").contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"gone\"}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error.code").value("REFRESH_TOKEN_INVALID"));
    }

    @Test
    void logoutReturnsSuccessWithoutData() throws Exception {
        mockMvc.perform(post("/api/auth/logout").contentType(MediaType.APPLICATION_JSON)
                .content("{\"refreshToken\":\"refresh-1\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data").doesNotExist());
    }
}
