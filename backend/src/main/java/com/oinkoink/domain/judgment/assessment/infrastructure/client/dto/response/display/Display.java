package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display;

import java.time.LocalDate;
import java.util.List;

/**
 * 사유 문구 재료. 판정 결과가 아니다.
 */
public record Display(
    String subjectLabel,
    String sourceLabel,
    String target,
    // 비교가 하나일 때 대표 비교의 사실 칸·집계(-284). 비교가 여럿이면 parts에만 있다
    String field,
    String agg,
    Object userValue,
    Threshold threshold,
    LocalDate baseDate,
    List<String> memberIds,
    List<DisplayPart> parts) {
}
