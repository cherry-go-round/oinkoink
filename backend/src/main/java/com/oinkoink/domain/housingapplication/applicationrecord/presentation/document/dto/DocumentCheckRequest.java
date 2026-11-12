package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.dto;

import java.time.LocalDate;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentTargetKey;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 서류 체크 저장 요청 본문(B16). 같은 항목에 다시 보내면 {@code state}·{@code issuedOn}을 통째로 바꾼다.
 *
 * @param requirementId 서류 요건 id. 재추출에도 유지되는 공고 쪽 값이다
 * @param targetKey {@code SELF}·{@code PERSON:{세대원 id}}·{@code HOUSEHOLD}. 형식은 {@link DocumentTargetKey}가 검사한다
 * @param issuedOn 실제 발급일. 모르면 null
 */
public record DocumentCheckRequest(
    @NotBlank @Size(max = 128) String requirementId,
    @NotNull DocumentStage stage,
    @NotBlank @Size(max = 256) String targetKey,
    @NotNull DocumentCheckState state,
    @Nullable LocalDate issuedOn) {

    public DocumentCheckServiceRequest toServiceRequest() {
        return new DocumentCheckServiceRequest(requirementId, stage, new DocumentTargetKey(targetKey), state, issuedOn);
    }
}
