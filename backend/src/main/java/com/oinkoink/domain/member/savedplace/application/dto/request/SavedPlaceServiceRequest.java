package com.oinkoink.domain.member.savedplace.application.dto.request;

import org.jspecify.annotations.Nullable;

/**
 * 저장할 장소 하나(명세 U7 추가·U8 수정). HTTP 요청에서 형식 검증을 마친 값을 그대로 옮겨 받는다.
 *
 * @param label 칩 이름
 * @param name 장소 이름
 * @param address 도로명주소. 없으면 null
 * @param latitude WGS84 위도
 * @param longitude WGS84 경도
 */
public record SavedPlaceServiceRequest(
    String label,
    String name,
    @Nullable String address,
    double latitude,
    double longitude) {
}
