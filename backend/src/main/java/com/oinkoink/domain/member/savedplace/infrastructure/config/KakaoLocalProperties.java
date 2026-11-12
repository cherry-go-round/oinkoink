package com.oinkoink.domain.member.savedplace.infrastructure.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

import com.oinkoink.domain.member.session.infrastructure.config.KakaoProperties;

/**
 * 카카오 로컬 키워드 검색 설정({@code oinkoink.kakao-local.*}, -627). 내 장소를 이름으로 찾을 때 쓴다. 키는 환경 변수로만
 * 주입한다. 카카오 로그인 설정({@link KakaoProperties})과 따로 둔다.
 *
 * @param keywordUri 키워드 검색 주소
 * @param restApiKey 카카오 REST API 키. 비어 있으면 부르지 않고 검색할 수 없다고 답한다
 * @param connectTimeout 연결 시간 상한
 * @param readTimeout 응답 시간 상한
 */
@ConfigurationProperties("oinkoink.kakao-local")
public record KakaoLocalProperties(
    String keywordUri,
    String restApiKey,
    Duration connectTimeout,
    Duration readTimeout) {
}
