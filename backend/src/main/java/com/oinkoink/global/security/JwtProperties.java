package com.oinkoink.global.security;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * JWT 발급 설정({@code oinkoink.auth.*}). 비밀값은 환경 변수로만 주입한다.
 *
 * @param jwtSecret HS256 서명 비밀값(base64 인코딩, 256비트 이상)
 * @param accessTokenTtl Access 토큰 수명
 * @param refreshTokenTtl Refresh 토큰 수명
 * @param signupTokenTtl 가입용 임시 토큰 수명
 */
@ConfigurationProperties("oinkoink.auth")
public record JwtProperties(
    String jwtSecret,
    Duration accessTokenTtl,
    Duration refreshTokenTtl,
    Duration signupTokenTtl) {
}
