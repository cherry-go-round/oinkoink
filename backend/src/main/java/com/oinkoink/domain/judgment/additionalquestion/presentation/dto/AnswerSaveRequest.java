package com.oinkoink.domain.judgment.additionalquestion.presentation.dto;

import java.util.List;

import org.jspecify.annotations.Nullable;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

/**
 * 추가 질문 답 저장 요청 본문(A23 -309, 명세 A23). 한 번에 한 질문만 저장한다. 칸이 둘이거나 자녀가 여럿이면 모두 담는다.
 */
public record AnswerSaveRequest(
    @Schema(description = "질문의 칸·대상별 답")
    @NotEmpty
    @Size(max = 50)
    List<@Valid @NotNull Answer> answers) {

    /**
     * @param fieldKey A22 {@code fields[].fieldKey} 그대로
     * @param subjectId A22 {@code subjects[].subjectId} 그대로
     * @param answerState ANSWERED·UNKNOWN·NOT_APPLICABLE
     * @param value ANSWERED일 때 값(입력 형식별 모양은 명세 A23). 그 밖은 null
     */
    public record Answer(
        @Schema(example = "sido_residence_start_date") @NotBlank @Size(max = 128) String fieldKey,
        @Schema(example = "SELF") @NotBlank @Size(max = 64) String subjectId,
        @Schema(example = "ANSWERED") @NotBlank String answerState,
        @Schema(example = "2021-03-12") @Nullable JsonNode value) {
    }
}
