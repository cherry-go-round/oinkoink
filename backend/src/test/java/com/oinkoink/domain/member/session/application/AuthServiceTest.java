package com.oinkoink.domain.member.session.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.oinkoink.domain.member.member.application.MemberSignupWriter;
import com.oinkoink.domain.member.member.application.exception.RequiredTermsNotAgreedException;
import com.oinkoink.domain.member.member.application.exception.UnknownTermException;
import com.oinkoink.domain.member.member.domain.Member;
import com.oinkoink.domain.member.member.domain.TermType;
import com.oinkoink.domain.member.member.infrastructure.MemberRepository;
import com.oinkoink.domain.member.session.application.dto.response.KakaoLoginResponse;
import com.oinkoink.domain.member.session.application.dto.response.LoginStatus;
import com.oinkoink.domain.member.session.application.dto.response.TokenResponse;
import com.oinkoink.domain.member.session.application.exception.AuthProviderUnavailableException;
import com.oinkoink.domain.member.session.application.exception.InvalidRefreshTokenException;
import com.oinkoink.domain.member.session.application.exception.InvalidSignupTokenException;
import com.oinkoink.domain.member.session.application.exception.KakaoLoginFailedException;
import com.oinkoink.domain.member.session.application.exception.PasswordLoginFailedException;
import com.oinkoink.domain.member.session.domain.RefreshToken;
import com.oinkoink.domain.member.session.infrastructure.RefreshTokenRepository;
import com.oinkoink.domain.member.session.infrastructure.client.KakaoApiException;
import com.oinkoink.domain.member.session.infrastructure.client.KakaoAuthClient;
import com.oinkoink.global.security.JwtProperties;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestClocks;

import io.jsonwebtoken.JwtException;

/**
 * 로그인 분기(신규/기존, 인가 코드·앱 SDK 토큰), 가입(필수 동의·중복 가입), 토큰 회전, 로그아웃 후 재발급 실패, 카카오 실패 분류를 본다.
 * 카카오 호출과 저장소는 모킹한다. 실제 DB 저장·UNIQUE 제약은 {@link SignupIntegrationTest}에서 본다.
 */
class AuthServiceTest {

    private final MemberRepository memberRepository = mock(MemberRepository.class);
    private final RefreshTokenRepository refreshTokenRepository = mock(RefreshTokenRepository.class);
    private final MemberSignupWriter memberSignupWriter = mock(MemberSignupWriter.class);
    private final KakaoAuthClient kakaoAuthClient = mock(KakaoAuthClient.class);
    private final JwtProvider jwtProvider = mock(JwtProvider.class);
    private final JwtProperties jwtProperties = new JwtProperties(
        "dGVzdC1vbmx5LWp3dC1zZWNyZXQtbXVzdC1iZS1hdC1sZWFzdC0yNTYtYml0cy1sb25n",
        Duration.ofMinutes(30), Duration.ofDays(30), Duration.ofMinutes(10));
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);

    private final AuthService authService = new AuthService(
        memberRepository, refreshTokenRepository, memberSignupWriter, kakaoAuthClient, jwtProvider, jwtProperties,
        passwordEncoder, TestClocks.DEFAULT, mock(PushDeviceLogoutPort.class));

    private static final OffsetDateTime NOW = OffsetDateTime.now(TestClocks.DEFAULT);
    private static final List<String> ALL_TERM_IDS = List.of("service", "privacy", "sensitive");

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

        KakaoLoginResponse response = authService.kakaoLogin("code", null, null);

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

        KakaoLoginResponse response = authService.kakaoLogin("code", null, "device-1");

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
    void tokenLoginNewUserGetsSignupRequired() {
        when(kakaoAuthClient.fetchKakaoSubjectByAccessToken("sdk-token")).thenReturn("kakao-1");
        when(memberRepository.findByKakaoSubject("kakao-1")).thenReturn(Optional.empty());
        when(jwtProvider.issueSignupToken("kakao-1")).thenReturn("signup-token");

        KakaoLoginResponse response = authService.kakaoTokenLogin("sdk-token", null);

        assertThat(response.status()).isEqualTo(LoginStatus.SIGNUP_REQUIRED);
        assertThat(response.signupToken()).isEqualTo("signup-token");
        verify(refreshTokenRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void tokenLoginExistingUserGetsTokensAndOnboardingFlag() {
        Member member = mock(Member.class);
        when(member.getMemberId()).thenReturn(7L);
        when(member.isOnboardingCompleted()).thenReturn(false);
        when(kakaoAuthClient.fetchKakaoSubjectByAccessToken("sdk-token")).thenReturn("kakao-1");
        when(memberRepository.findByKakaoSubject("kakao-1")).thenReturn(Optional.of(member));
        when(jwtProvider.issueAccessToken(7L)).thenReturn("access-token");

        KakaoLoginResponse response = authService.kakaoTokenLogin("sdk-token", "device-1");

        assertThat(response.status()).isEqualTo(LoginStatus.AUTHENTICATED);
        assertThat(response.accessToken()).isEqualTo("access-token");
        assertThat(response.onboardingCompleted()).isFalse();
        ArgumentCaptor<RefreshToken> saved = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(saved.capture());
        assertThat(saved.getValue().getDeviceId()).isEqualTo("device-1");
    }

    @Test
    void tokenLoginRejectedTokenBecomesLoginFailed() {
        when(kakaoAuthClient.fetchKakaoSubjectByAccessToken("other-app-token"))
            .thenThrow(new KakaoApiException(KakaoApiException.Reason.INVALID_GRANT, "다른 앱"));

        assertThatThrownBy(() -> authService.kakaoTokenLogin("other-app-token", null))
            .isInstanceOf(KakaoLoginFailedException.class);
    }

    @Test
    void tokenLoginKakaoUnavailableBecomesProviderUnavailable() {
        when(kakaoAuthClient.fetchKakaoSubjectByAccessToken("sdk-token"))
            .thenThrow(new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "연결 실패"));

        assertThatThrownBy(() -> authService.kakaoTokenLogin("sdk-token", null))
            .isInstanceOf(AuthProviderUnavailableException.class);
    }

    @Test
    void refreshRotatesTokenAndRevokesOld() {
        RefreshToken current = new RefreshToken(7L, "hash", "device-1", NOW.plusDays(10));
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(current));
        when(jwtProvider.issueAccessToken(7L)).thenReturn("new-access");

        TokenResponse response = authService.refresh("raw-refresh");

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
        RefreshToken revoked = new RefreshToken(7L, "hash", null, NOW.plusDays(10));
        revoked.revoke(NOW);
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(revoked));

        assertThatThrownBy(() -> authService.refresh("raw-refresh"))
            .isInstanceOf(InvalidRefreshTokenException.class);
        verify(refreshTokenRepository, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void refreshWithExpiredTokenFails() {
        RefreshToken expired = new RefreshToken(7L, "hash", null, NOW.minusDays(1));
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> authService.refresh("raw-refresh"))
            .isInstanceOf(InvalidRefreshTokenException.class);
    }

    @Test
    void refreshWithUnknownTokenFails() {
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.refresh("raw-refresh"))
            .isInstanceOf(InvalidRefreshTokenException.class);
    }

    @Test
    void logoutRevokesPresentedToken() {
        RefreshToken token = new RefreshToken(7L, "hash", null, NOW.plusDays(10));
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(token));

        authService.logout("raw-refresh");

        assertThat(token.getRevokedAt()).isNotNull();
    }

    @Test
    void logoutWithUnknownTokenIsIdempotent() {
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.empty());

        authService.logout("raw-refresh");
        // 예외 없이 성공한다
    }

    @Test
    void signupCreatesMemberWithAgreedTermsAndIssuesTokens() {
        Member member = memberWithId(7L);
        when(jwtProvider.parseKakaoSubject("signup-token")).thenReturn("kakao-1");
        when(memberRepository.findByKakaoSubject("kakao-1")).thenReturn(Optional.empty());
        when(memberSignupWriter.createMember(eq("kakao-1"), any(), any())).thenReturn(member);
        when(jwtProvider.issueAccessToken(7L)).thenReturn("access-token");

        TokenResponse response = authService.signup("signup-token", ALL_TERM_IDS, "device-1");

        assertThat(response.accessToken()).isEqualTo("access-token");
        assertThat(response.refreshToken()).isNotBlank();
        verify(memberSignupWriter).createMember(eq("kakao-1"),
            eq(EnumSet.of(TermType.SERVICE, TermType.PRIVACY, TermType.SENSITIVE)), any());
        ArgumentCaptor<RefreshToken> saved = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(saved.capture());
        assertThat(saved.getValue().getMemberId()).isEqualTo(7L);
        assertThat(saved.getValue().getDeviceId()).isEqualTo("device-1");
    }

    @Test
    void signupWithoutSensitiveConsentSavesNothing() {
        when(jwtProvider.parseKakaoSubject("signup-token")).thenReturn("kakao-1");

        assertThatThrownBy(() -> authService.signup(
            "signup-token", List.of("service", "privacy"), null))
            .isInstanceOf(RequiredTermsNotAgreedException.class);
        verify(memberSignupWriter, never()).createMember(any(), any(), any());
        verify(refreshTokenRepository, never()).save(any());
    }

    @Test
    void signupWithUnknownTermIdFails() {
        when(jwtProvider.parseKakaoSubject("signup-token")).thenReturn("kakao-1");

        assertThatThrownBy(() -> authService.signup(
            "signup-token", List.of("service", "privacy", "sensitive", "marketing"), null))
            .isInstanceOf(UnknownTermException.class);
        verify(memberSignupWriter, never()).createMember(any(), any(), any());
    }

    @Test
    void signupWithInvalidTokenFails() {
        when(jwtProvider.parseKakaoSubject("bad-token")).thenThrow(new JwtException("만료"));

        assertThatThrownBy(() -> authService.signup("bad-token", ALL_TERM_IDS, null))
            .isInstanceOf(InvalidSignupTokenException.class);
        verify(memberSignupWriter, never()).createMember(any(), any(), any());
    }

    @Test
    void signupForExistingMemberIssuesTokensWithoutCreating() {
        Member member = memberWithId(7L);
        when(jwtProvider.parseKakaoSubject("signup-token")).thenReturn("kakao-1");
        when(memberRepository.findByKakaoSubject("kakao-1")).thenReturn(Optional.of(member));
        when(jwtProvider.issueAccessToken(7L)).thenReturn("access-token");

        TokenResponse response = authService.signup("signup-token", ALL_TERM_IDS, null);

        assertThat(response.accessToken()).isEqualTo("access-token");
        verify(memberSignupWriter, never()).createMember(any(), any(), any());
    }

    @Test
    void signupRaceFallsBackToMemberSavedFirst() {
        Member member = memberWithId(7L);
        when(jwtProvider.parseKakaoSubject("signup-token")).thenReturn("kakao-1");
        when(memberRepository.findByKakaoSubject("kakao-1"))
            .thenReturn(Optional.empty())
            .thenReturn(Optional.of(member));
        when(memberSignupWriter.createMember(eq("kakao-1"), any(), any()))
            .thenThrow(new DataIntegrityViolationException("uq_member__kakao_subject"));
        when(jwtProvider.issueAccessToken(7L)).thenReturn("access-token");

        TokenResponse response = authService.signup("signup-token", ALL_TERM_IDS, null);

        assertThat(response.accessToken()).isEqualTo("access-token");
    }

    @Test
    void kakaoInvalidGrantBecomesLoginFailed() {
        when(kakaoAuthClient.fetchKakaoSubject("bad", null))
            .thenThrow(new KakaoApiException(KakaoApiException.Reason.INVALID_GRANT, "거부"));

        assertThatThrownBy(() -> authService.kakaoLogin("bad", null, null))
            .isInstanceOf(KakaoLoginFailedException.class);
    }

    @Test
    void kakaoUnavailableBecomesProviderUnavailable() {
        when(kakaoAuthClient.fetchKakaoSubject("code", null))
            .thenThrow(new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "연결 실패"));

        assertThatThrownBy(() -> authService.kakaoLogin("code", null, null))
            .isInstanceOf(AuthProviderUnavailableException.class);
    }

    @Test
    void passwordLoginWithCorrectPasswordGetsTokensAndOnboardingFlag() {
        Member member = memberWithId(7L);
        when(member.getPasswordHash()).thenReturn(passwordEncoder.encode("right-password"));
        when(member.isOnboardingCompleted()).thenReturn(false);
        when(memberRepository.findByLoginId("qx001")).thenReturn(Optional.of(member));
        when(jwtProvider.issueAccessToken(7L)).thenReturn("access-token");

        KakaoLoginResponse response = authService.passwordLogin(
            "qx001", "right-password", "device-1");

        assertThat(response.status()).isEqualTo(LoginStatus.AUTHENTICATED);
        assertThat(response.accessToken()).isEqualTo("access-token");
        assertThat(response.refreshToken()).isNotBlank();
        assertThat(response.onboardingCompleted()).isFalse();
        verify(refreshTokenRepository).save(any(RefreshToken.class));
    }

    @Test
    void passwordLoginWithWrongPasswordFails() {
        Member member = memberWithId(7L);
        when(member.getPasswordHash()).thenReturn(passwordEncoder.encode("right-password"));
        when(memberRepository.findByLoginId("qx001")).thenReturn(Optional.of(member));

        assertThatThrownBy(() -> authService.passwordLogin("qx001", "wrong", null))
            .isInstanceOf(PasswordLoginFailedException.class);
        verify(refreshTokenRepository, never()).save(any());
    }

    @Test
    void passwordLoginWithUnknownIdFails() {
        when(memberRepository.findByLoginId("nobody")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.passwordLogin("nobody", "any", null))
            .isInstanceOf(PasswordLoginFailedException.class);
        verify(refreshTokenRepository, never()).save(any());
    }

    private static Member memberWithId(Long memberId) {
        Member member = mock(Member.class);
        when(member.getMemberId()).thenReturn(memberId);
        return member;
    }
}
