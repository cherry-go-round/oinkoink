package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response;

import java.time.LocalDate;

public record BaseDate(String kind, LocalDate date) {
}
