package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display;

public record DisplayPart(
    String field,
    String agg,
    Object userValue,
    Threshold threshold,
    String result) {
}
