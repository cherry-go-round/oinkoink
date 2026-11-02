package com.oinkoink.domain.member.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.oinkoink.domain.member.application.dto.request.KakaoLoginRequest;
import com.oinkoink.domain.member.application.dto.request.LogoutRequest;
import com.oinkoink.domain.member.application.dto.request.TokenRefreshRequest;
import com.oinkoink.domain.member.application.dto.response.KakaoLoginResponse;
import com.oinkoink.domain.member.application.dto.response.LoginStatus;
import com.oinkoink.domain.member.application.dto.response.TokenResponse;
import com.oinkoink.domain.member.domain.entity.Member;
import com.oinkoink.domain.member.domain.entity.RefreshToken;
import com.oinkoink.domain.member.infrastructure.client.KakaoApiException;
import com.oinkoink.domain.member.infrastructure.client.KakaoAuthClient;
import com.oinkoink.domain.member.infrastructure.persistence.MemberRepository;
import com.oinkoink.domain.member.infrastructure.persistence.RefreshTokenRepository;
import com.oinkoink.global.security.JwtProperties;
import com.oinkoink.global.security.JwtProvider;

/**
 * 로그인 분기(신규/기존), 토큰 회전, 로그아웃 후 재발급 실패, 카카오 실패 분류를 본다. 카카오 호출과 저장소는 모킹한다.
 */
class AuthServiceTest {

    private final MemberRepository memberRepository = mock(MemberRepository.class);
    private final RefreshTokenRepository refreshTokenRepository = mock(RefreshTokenRepository.class);
    private final KakaoAuthClient kakaoAuthClient = mock(KakaoAuthClient.class);
    private final JwtProvider jwtProvider = mock(JwtProvider.class);
    private final JwtProperties jwtProperties = new JwtProperties(
        "dGVzdC1vbmx5LWp3dC1zZWNyZXQtbXVzdC1iZS1hdC1sZWFzdC0yNTYtYml0cy1sb25n",
        Duration.ofMinutes(30), Duration.ofDays(30), Duration.ofMinutes(10));

    private final AuthService authService = new AuthService(
        memberRepository, refreshTokenRepository, kakaoAuthClient, jwtProvider, jwtProperties);

    @Test
    void authorizeUrlComesFromKakaoClient() {
        when(kakaoAuthClient.createAuthorizeUrl()).thenReturn("https://kauth.example.test/oauth/authorize?x=1");

        assertThat(authService.getKakaoAuthorizeUrl().url()).isEqualTo("https://kauth.example.test/oauth/authorize?x=1");
    }

    @Test
    void newUserGetsSignupRequiredWithoutRefreshToken() {
        when(kakaoAuthClient.fetchKakaoSubject("code", null)).thenReturn("kakao-1");
        when(memberRepository.findByKakaoSubject("kakao-1")).thenReturn(Optional.empty());
        when(jwtProvider.issueSignupToken("kakao-1")).thenReturn("signup-token");

        KakaoLoginResponse response = authService.kakaoLogin(new KakaoLoginRequest("code", null, null));

        assertThat(response.status()).isEqualTo(LoginStatus.SIGNUP_REQUIRED);
        assertThat(response.signupToken()).isEqualTo("signup-token");
        assertThat(response.accessToken()).isNull();
        verify(refreshTokenRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void existingUserGetsTokensAndOnboardingFlag() {
        Member member = mock(Member.class);
        when(member.getMemberId()).thenReturn(7L);
        when(member.isOnboardingCompleted()).thenReturn(true);
        when(kakaoAuthClient.fetchKakaoSubject("code", null)).thenReturn("kakao-1");
        when(memberRepository.findByKakaoSubject("kakao-1")).thenReturn(Optional.of(member));
        when(jwtProvider.issueAccessToken(7L)).thenReturn("access-token");

        KakaoLoginResponse response = authService.kakaoLogin(new KakaoLoginRequest("code", null, "device-1"));

        assertThat(response.status()).isEqualTo(LoginStatus.AUTHENTICATED);
        assertThat(response.accessToken()).isEqualTo("access-token");
        assertThat(response.refreshToken()).isNotBlank();
        assertThat(response.onboardingCompleted()).isTrue();

        ArgumentCaptor<RefreshToken> saved = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(saved.capture());
        assertThat(saved.getValue().getMemberId()).isEqualTo(7L);
        assertThat(saved.getValue().getDeviceId()).isEqualTo("device-1");
    }

    @Test
    void refreshRotatesTokenAndRevokesOld() {
        RefreshToken current = new RefreshToken(7L, "hash", "device-1", OffsetDateTime.now().plusDays(10));
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(current));
        when(jwtProvider.issueAccessToken(7L)).thenReturn("new-access");

        TokenResponse response = authService.refresh(new TokenRefreshRequest("raw-refresh"));

        assertThat(response.accessToken()).isEqualTo("new-access");
        assertThat(response.refreshToken()).isNotBlank();
        assertThat(current.getRevokedAt()).as("이전 토큰은 폐기(회전)").isNotNull();

        ArgumentCaptor<RefreshToken> saved = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(saved.capture());
        assertThat(saved.getValue().getMemberId()).isEqualTo(7L);
        assertThat(saved.getValue().getDeviceId()).isEqualTo("device-1");
    }

    @Test
    void refreshWithRevokedTokenFails() {
        RefreshToken revoked = new RefreshToken(7L, "hash", null, OffsetDateTime.now().plusDays(10));
        revoked.revoke(OffsetDateTime.now());
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(revoked));

        assertThatThrownBy(() -> authService.refresh(new TokenRefreshRequest("raw-refresh")))
            .isInstanceOf(InvalidRefreshTokenException.class);
        verify(refreshTokenRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void refreshWithExpiredTokenFails() {
        RefreshToken expired = new RefreshToken(7L, "hash", null, OffsetDateTime.now().minusDays(1));
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> authService.refresh(new TokenRefreshRequest("raw-refresh")))
            .isInstanceOf(InvalidRefreshTokenException.class);
    }

    @Test
    void refreshWithUnknownTokenFails() {
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.refresh(new TokenRefreshRequest("raw-refresh")))
            .isInstanceOf(InvalidRefreshTokenException.class);
    }

    @Test
    void logoutRevokesPresentedToken() {
        RefreshToken token = new RefreshToken(7L, "hash", null, OffsetDateTime.now().plusDays(10));
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(token));

        authService.logout(new LogoutRequest("raw-refresh"));

        assertThat(token.getRevokedAt()).isNotNull();
    }

    @Test
    void logoutWithUnknownTokenIsIdempotent() {
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.empty());

        authService.logout(new LogoutRequest("raw-refresh"));
        // 예외 없이 성공한다
    }

    @Test
    void kakaoInvalidGrantBecomesLoginFailed() {
        when(kakaoAuthClient.fetchKakaoSubject("bad", null))
            .thenThrow(new KakaoApiException(KakaoApiException.Reason.INVALID_GRANT, "거부"));

        assertThatThrownBy(() -> authService.kakaoLogin(new KakaoLoginRequest("bad", null, null)))
            .isInstanceOf(KakaoLoginFailedException.class);
    }

    @Test
    void kakaoUnavailableBecomesProviderUnavailable() {
        when(kakaoAuthClient.fetchKakaoSubject("code", null))
            .thenThrow(new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "연결 실패"));

        assertThatThrownBy(() -> authService.kakaoLogin(new KakaoLoginRequest("code", null, null)))
            .isInstanceOf(AuthProviderUnavailableException.class);
    }
}
