package com.oinkoink.domain.member.session.infrastructure.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 카카오 인증 호출 설정({@code oinkoink.kakao.*}). 키·비밀값은 환경 변수로만 주입한다.
 *
 * @param authorizeUri 카카오 로그인(인가) 화면 주소
 * @param tokenUri 카카오 토큰 교환 주소
 * @param userInfoUri 카카오 사용자 정보 조회 주소
 * @param tokenInfoUri 카카오 액세스 토큰 정보 조회 주소(앱 SDK 로그인, S15P31A303-575)
 * @param appId 카카오 앱 ID(콘솔 앱 키 화면의 숫자). 앱 SDK가 준 토큰이 우리 앱의 것인지 확인한다
 * @param clientId 카카오 REST API 키
 * @param clientSecret 카카오 보안 키(앱에서 ON일 때만 필요). 빈 값이면 보내지 않는다
 * @param redirectUri 카카오 콘솔에 등록한 Redirect URI. 인가 주소와 토큰 교환에 쓴다
 * @param connectTimeout 연결 시간 상한
 * @param readTimeout 응답 시간 상한
 */
@ConfigurationProperties("oinkoink.kakao")
public record KakaoProperties(
    String authorizeUri,
    String tokenUri,
    String userInfoUri,
    String tokenInfoUri,
    long appId,
    String clientId,
    String clientSecret,
    String redirectUri,
    Duration connectTimeout,
    Duration readTimeout) {
}
