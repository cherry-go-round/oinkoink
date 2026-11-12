package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track;

/**
 * 순위·구간 단위. value는 숫자 또는 문자열이다.
 */
public record ScopeUnit(String kind, Object value) {
}
