package com.oinkoink.domain.member.infrastructure.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 카카오 인증 호출 설정({@code oinkoink.kakao.*}). 키·비밀값은 환경 변수로만 주입한다.
 *
 * @param tokenUri 카카오 토큰 교환 주소
 * @param userInfoUri 카카오 사용자 정보 조회 주소
 * @param clientId 카카오 REST API 키
 * @param clientSecret 카카오 보안 키(앱에서 ON일 때만 필요). 빈 값이면 보내지 않는다
 * @param connectTimeout 연결 시간 상한
 * @param readTimeout 응답 시간 상한
 */
@ConfigurationProperties("oinkoink.kakao")
public record KakaoProperties(
    String tokenUri,
    String userInfoUri,
    String clientId,
    String clientSecret,
    Duration connectTimeout,
    Duration readTimeout) {
}
