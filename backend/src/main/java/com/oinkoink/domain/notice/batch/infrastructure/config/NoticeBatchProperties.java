package com.oinkoink.domain.notice.batch.infrastructure.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 배치 트리거 호출 설정({@code oinkoink.notice-batch.*}). 켜기와 시각은 스케줄러 설정이 읽는다.
 *
 * @param baseUrl ai-api 주소. 판정 API와 같은 서버다
 * @param connectTimeout 연결 시간 상한
 * @param readTimeout 응답 시간 상한
 * @param maxAttempts 처음 호출을 포함한 최대 호출 수
 * @param retryDelay 다시 보내기 전 기다리는 시간
 */
@ConfigurationProperties("oinkoink.notice-batch")
public record NoticeBatchProperties(
    String baseUrl,
    Duration connectTimeout,
    Duration readTimeout,
    int maxAttempts,
    Duration retryDelay) {
}
