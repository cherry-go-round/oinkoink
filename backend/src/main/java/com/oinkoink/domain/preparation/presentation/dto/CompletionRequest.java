package com.oinkoink.domain.preparation.presentation.dto;

import jakarta.validation.constraints.NotNull;

/** 할 일 완료 여부 변경 요청 본문. */
public record CompletionRequest(@NotNull Boolean completed) {
}
