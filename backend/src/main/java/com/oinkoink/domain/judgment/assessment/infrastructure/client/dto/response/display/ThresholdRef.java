package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display;

import java.util.Map;

/**
 * 기준값을 찾은 기준표(-284). axes는 판정에 쓴 축 값이다(예: {"household_size": 3}).
 */
public record ThresholdRef(String lookupTableId, Map<String, Object> axes, String sourceLabel) {
}
