package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request;

import java.util.List;
import java.util.Map;

/**
 * 과거 당첨·계약 이력. state: NONE·NOT_SET·UNKNOWN·HAS.
 */
public record History(String state, List<Map<String, Object>> records) {
}
