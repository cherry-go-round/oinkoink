package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response;

import java.util.List;

/**
 * 임대 조건·일정 항목이 사용자에게 해당하는지. object: RENT_CONDITION·SCHEDULE_ITEM.
 */
public record Applies(String object, String id, String applies, List<String> missingFields) {
}
