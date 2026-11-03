package com.oinkoink.global.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;

import javax.crypto.SecretKey;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

/**
 * JWT(HS256) 발급·검증. Access 토큰은 회원 번호를, 가입용 임시 토큰은 카카오 회원 번호를 담고 {@code type}으로 용도를 구분한다.
 *
 * <p>용도 claim으로 가입용 토큰이 일반 API 인증에 쓰이는 것을 막는다. 만료·위조는 {@link JwtException}으로 던진다.
 */
public class JwtProvider {

    private static final String TYPE_CLAIM = "type";
    private static final String ACCESS_TYPE = "access";
    private static final String SIGNUP_TYPE = "signup";

    private final SecretKey key;
    private final JwtProperties properties;
    private final Clock clock;

    public JwtProvider(JwtProperties properties, Clock clock) {
        this.key = Keys.hmacShaKeyFor(Base64.getDecoder().decode(properties.jwtSecret()));
        this.properties = properties;
        this.clock = clock;
    }

    /** 로그인 성공한 회원의 Access 토큰. subject는 회원 번호다 */
    public String issueAccessToken(Long memberId) {
        return issue(String.valueOf(memberId), ACCESS_TYPE, properties.accessTokenTtl());
    }

    /** 신규 사용자의 가입용 임시 토큰(-167에서 사용). subject는 카카오 회원 번호다 */
    public String issueSignupToken(String kakaoSubject) {
        return issue(kakaoSubject, SIGNUP_TYPE, properties.signupTokenTtl());
    }

    /**
     * Access 토큰을 검증하고 회원 번호를 돌려준다.
     *
     * @throws io.jsonwebtoken.ExpiredJwtException 만료된 토큰
     * @throws JwtException 서명 위조·형식 오류·용도 불일치 등 그 밖의 무효 토큰
     */
    public Long parseMemberId(String accessToken) {
        Claims claims = parseClaims(accessToken, ACCESS_TYPE);
        try {
            return Long.valueOf(claims.getSubject());
        } catch (NumberFormatException exception) {
            throw new JwtException("회원 번호 형식이 올바르지 않습니다.");
        }
    }

    /**
     * 가입용 임시 토큰을 검증하고 카카오 회원 번호를 돌려준다(-167).
     *
     * @throws io.jsonwebtoken.ExpiredJwtException 만료된 토큰
     * @throws JwtException 서명 위조·형식 오류·용도 불일치(Access 토큰 등) 등 그 밖의 무효 토큰
     */
    public String parseKakaoSubject(String signupToken) {
        String kakaoSubject = parseClaims(signupToken, SIGNUP_TYPE).getSubject();
        if (kakaoSubject == null || kakaoSubject.isBlank()) {
            throw new JwtException("카카오 회원 번호가 없습니다.");
        }
        return kakaoSubject;
    }

    private Claims parseClaims(String token, String expectedType) {
        Claims claims = Jwts.parser()
            .verifyWith(key)
            .build()
            .parseSignedClaims(token)
            .getPayload();
        if (!expectedType.equals(claims.get(TYPE_CLAIM, String.class))) {
            throw new JwtException("토큰 용도가 올바르지 않습니다.");
        }
        return claims;
    }

    private String issue(String subject, String type, Duration ttl) {
        Instant now = clock.instant();
        return Jwts.builder()
            .subject(subject)
            .claim(TYPE_CLAIM, type)
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plus(ttl)))
            .signWith(key)
            .compact();
    }
}
