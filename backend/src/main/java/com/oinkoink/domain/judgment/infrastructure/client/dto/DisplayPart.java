package com.oinkoink.domain.judgment.infrastructure.client.dto;

public record DisplayPart(
    String field,
    String agg,
    Object userValue,
    Threshold threshold,
    String result) {
}
