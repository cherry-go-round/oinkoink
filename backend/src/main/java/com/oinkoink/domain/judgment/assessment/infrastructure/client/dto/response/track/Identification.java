package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track;

import java.util.List;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;

/**
 * 신청 구분 판정에 사용한 정보.
 *
 * @param display 유형 구분 조건의 표시 재료. 조건이 없으면 null이다.
 */
public record Identification(
    String idStatus,
    List<String> usedFields,
    List<String> missingFields,
    List<String> evidenceClauseIds,
    Display display) {
}
