package com.oinkoink.domain.member.savedplace.presentation.dto;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.savedplace.application.dto.request.SavedPlaceServiceRequest;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 저장할 장소 하나(명세 U7 추가·U8 수정). U8은 보낸 내용으로 통째 바꾼다. 좌표는 FE가 장소 검색으로 얻는다.
 *
 * @param label 칩 이름 1~10자(「직장」·「학교」 또는 회원이 쓴 이름)
 * @param name 장소 이름 1~50자
 * @param address 도로명주소. 없으면 비운다
 * @param latitude WGS84 위도(국내 33~39)
 * @param longitude WGS84 경도(국내 124~132)
 */
public record PlaceRequest(
    @Schema(example = "직장") @NotBlank @Size(max = 10) String label,
    @Schema(example = "역삼역 2호선") @NotBlank @Size(max = 50) String name,
    @Schema(example = "서울 강남구 강남대로 지하 396") @Nullable @Size(max = 200) String address,
    @Schema(example = "37.500622") @NotNull @DecimalMin("33") @DecimalMax("39") Double latitude,
    @Schema(example = "127.036456") @NotNull @DecimalMin("124") @DecimalMax("132") Double longitude) {

    public SavedPlaceServiceRequest toServiceRequest() {
        return new SavedPlaceServiceRequest(label.strip(), name.strip(),
            address == null || address.isBlank() ? null : address.strip(), latitude, longitude);
    }
}
