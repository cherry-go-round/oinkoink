package com.oinkoink.domain.member.savedplace.presentation.dto;

import java.time.LocalTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.savedplace.application.dto.request.CommuteServiceRequest;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 출퇴근 경로 요청(명세 A29). 도착 좌표는 싣지 않고 저장한 장소 ID로 보낸다.
 *
 * @param placeId 도착 장소 ID(U6 {@code placeId})
 * @param departAt 출발 시각 {@code HH:mm}(KST). 비우면 08:00
 * @param origins 출발점 1~10개
 */
public record CommuteRequest(
    @Schema(example = "12") @NotBlank String placeId,
    @Schema(example = "08:00") @Nullable @Pattern(regexp = "^([01]\\d|2[0-3]):[0-5]\\d$") String departAt,
    @NotNull @Size(min = 1, max = 10) List<@Valid @NotNull Origin> origins) {

    public CommuteServiceRequest toServiceRequest() {
        return new CommuteServiceRequest(
            placeId,
            departAt == null ? null : LocalTime.parse(departAt),
            origins.stream()
                .map(origin -> new CommuteServiceRequest.Origin(origin.key(), origin.latitude(), origin.longitude()))
                .toList());
    }

    /**
     * 출발점 하나.
     *
     * @param key FE가 정하는 구분값(예: A28 단지는 {@code {noticeId}#{순번}}). 응답에 그대로 돌려준다
     * @param latitude WGS84 위도(국내 33~39)
     * @param longitude WGS84 경도(국내 124~132)
     */
    public record Origin(
        @Schema(example = "N-LH-2015122300020987#0") @NotBlank @Size(max = 100) String key,
        @Schema(example = "37.4007") @NotNull @DecimalMin("33") @DecimalMax("39") Double latitude,
        @Schema(example = "126.7246") @NotNull @DecimalMin("124") @DecimalMax("132") Double longitude) {
    }
}
