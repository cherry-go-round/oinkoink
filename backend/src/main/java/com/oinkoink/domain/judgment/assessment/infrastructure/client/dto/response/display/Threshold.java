package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display;

/**
 * 비교 기준값. 기준표에서 찾은 값이면 ref에 그 출처가 온다(-284).
 */
public record Threshold(String op, Object value, String unit, ThresholdRef ref) {
}
