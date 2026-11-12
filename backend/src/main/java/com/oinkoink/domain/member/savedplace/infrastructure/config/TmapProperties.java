package com.oinkoink.domain.member.savedplace.infrastructure.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * TMAP 대중교통 경로 호출 설정({@code oinkoink.tmap.*}, -508). 앱 키는 환경 변수로만 주입한다.
 *
 * @param transitUri 대중교통 전체 경로 주소({@code POST /transit/routes})
 * @param appKey SK open API 앱 키. 비어 있으면 부르지 않고 모든 칸이 UNAVAILABLE이다
 * @param dailyCallLimit 하루(KST) 제공사 호출 상한. 예산(8,800원)을 지킨다. 0이면 부르지 않는다(비상 정지)
 * @param connectTimeout 연결 시간 상한
 * @param readTimeout 응답 시간 상한. 넘으면 그 칸만 UNAVAILABLE이다
 * @param cacheTtl 같은 출발·도착·시각 결과를 다시 쓰는 시간
 */
@ConfigurationProperties("oinkoink.tmap")
public record TmapProperties(
    String transitUri,
    String appKey,
    int dailyCallLimit,
    Duration connectTimeout,
    Duration readTimeout,
    Duration cacheTtl) {
}
