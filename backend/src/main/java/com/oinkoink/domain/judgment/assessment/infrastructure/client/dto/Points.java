package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto;

import java.util.List;

public record Points(
    boolean applicable,
    List<PointItem> items,
    Integer totalKnown,
    Integer max,
    Boolean undetermined) {
}
