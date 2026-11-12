package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto;

import java.util.List;

public record Documents(String stage, String nextStage, List<DocItem> items) {
}
