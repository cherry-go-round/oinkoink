package com.oinkoink.domain.judgment.assessment.infrastructure.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 판정 API 호출 설정({@code oinkoink.judgment.*}). 시간 상한은 판정 API 쪽과 같은 값을 쓴다(-249).
 *
 * @param baseUrl 판정 API 주소
 * @param connectTimeout 연결 시간 상한
 * @param detailTimeout 상세 판정 응답 시간 상한
 * @param batchTimeout 묶음 판정 응답 시간 상한(나눠 보낸 덩어리 하나 기준)
 */
@ConfigurationProperties("oinkoink.judgment")
public record JudgmentClientProperties(
    String baseUrl,
    Duration connectTimeout,
    Duration detailTimeout,
    Duration batchTimeout) {
}
