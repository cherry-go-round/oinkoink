package com.oinkoink.domain.housingapplication.applicationrecord.presentation.confirmation.dto;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.ConfirmationHide;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 상태 확인 건 숨김 요청(B19). Controller가 값을 꺼내 서비스에 넘긴다(ADR 0014).
 *
 * @param confirmationKey B18 {@code confirmationKey} 그대로
 * @param hide TODAY(오늘 하루)·PERMANENT(다시 보지 않기)
 */
public record ConfirmationHideRequest(
    @Schema(description = "B18 confirmationKey 그대로", example = "SUBMITTED:DOC_TARGET_ANNOUNCE")
    @NotBlank
    @Size(max = 256)
    String confirmationKey,
    @Schema(description = "TODAY: 오늘(KST) 하루 숨김, PERMANENT: 이 확인 건 다시 보지 않기", example = "TODAY")
    @NotNull
    ConfirmationHide hide) {
}
