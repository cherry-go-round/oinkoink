package com.oinkoink.domain.judgment.dto;

public record DisplayPart(
    String field,
    String agg,
    Object userValue,
    Threshold threshold,
    String result) {
}
