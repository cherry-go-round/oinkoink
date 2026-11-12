package com.oinkoink.domain.judgment.noticeanswer.presentation.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 내 신청 구분 지정 요청 본문(A6 -358, 명세 A6).
 *
 * @param trackId A1 {@code tracks[].trackId}. 판정 기록 id의 신청 구분 부분과 같은 모양이다
 */
public record MyTrackRequest(
    @Schema(description = "A1 tracks[].trackId", example = "AT-M08-youth-general")
    @NotNull
    @Pattern(regexp = "^[A-Za-z0-9_.-]{1,128}$")
    String trackId) {
}
