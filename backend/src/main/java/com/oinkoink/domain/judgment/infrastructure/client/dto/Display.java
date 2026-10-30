package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * 사유 문구 재료. 판정 결과가 아니다.
 */
public record Display(
    String subjectLabel,
    String sourceLabel,
    String target,
    Object userValue,
    Threshold threshold,
    LocalDate baseDate,
    List<String> memberIds,
    List<DisplayPart> parts) {
}
