package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.document;

import java.util.List;

public record Documents(String stage, String nextStage, List<DocItem> items) {
}
