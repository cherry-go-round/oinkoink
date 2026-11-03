package com.oinkoink.global.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;

/**
 * JWT 발급·검증. 용도 구분과 만료·위조 처리를 본다. Spring 없이 순수 단위로 돌린다.
 */
class JwtProviderTest {

    // 테스트용 가짜 비밀값(base64, 256비트 이상)
    private static final String SECRET = "dGVzdC1vbmx5LWp3dC1zZWNyZXQtbXVzdC1iZS1hdC1sZWFzdC0yNTYtYml0cy1sb25n";

    private final JwtProperties properties = new JwtProperties(
        SECRET, Duration.ofMinutes(30), Duration.ofDays(30), Duration.ofMinutes(10));
    private final JwtProvider jwtProvider = new JwtProvider(properties, Clock.systemUTC());

    @Test
    void accessTokenRoundTripsToMemberId() {
        String token = jwtProvider.issueAccessToken(42L);

        assertThat(jwtProvider.parseMemberId(token)).isEqualTo(42L);
    }

    @Test
    void signupTokenIsRejectedAsAccessToken() {
        String signupToken = jwtProvider.issueSignupToken("kakao-123");

        assertThatThrownBy(() -> jwtProvider.parseMemberId(signupToken))
            .isInstanceOf(JwtException.class);
    }

    @Test
    void signupTokenRoundTripsToKakaoSubject() {
        String signupToken = jwtProvider.issueSignupToken("kakao-123");

        assertThat(jwtProvider.parseKakaoSubject(signupToken)).isEqualTo("kakao-123");
    }

    @Test
    void accessTokenIsRejectedAsSignupToken() {
        String accessToken = jwtProvider.issueAccessToken(42L);

        assertThatThrownBy(() -> jwtProvider.parseKakaoSubject(accessToken))
            .isInstanceOf(JwtException.class);
    }

    @Test
    void expiredSignupTokenThrowsExpired() {
        Clock past = Clock.fixed(Instant.now().minus(Duration.ofHours(1)), ZoneOffset.UTC);
        String expired = new JwtProvider(properties, past).issueSignupToken("kakao-123");

        assertThatThrownBy(() -> jwtProvider.parseKakaoSubject(expired))
            .isInstanceOf(ExpiredJwtException.class);
    }

    @Test
    void expiredAccessTokenThrowsExpired() {
        Clock past = Clock.fixed(Instant.now().minus(Duration.ofHours(1)), ZoneOffset.UTC);
        JwtProvider pastProvider = new JwtProvider(properties, past);
        String expired = pastProvider.issueAccessToken(42L);

        assertThatThrownBy(() -> jwtProvider.parseMemberId(expired))
            .isInstanceOf(ExpiredJwtException.class);
    }

    @Test
    void tamperedTokenIsInvalid() {
        String token = jwtProvider.issueAccessToken(42L);
        String tampered = token.substring(0, token.length() - 2) + (token.endsWith("a") ? "b" : "a");

        assertThatThrownBy(() -> jwtProvider.parseMemberId(tampered))
            .isInstanceOf(JwtException.class);
    }
}
