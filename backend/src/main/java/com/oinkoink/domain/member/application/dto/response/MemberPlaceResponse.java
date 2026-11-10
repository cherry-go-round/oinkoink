package com.oinkoink.domain.member.application.dto.response;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.domain.place.MemberPlace;

/**
 * 장소 하나(명세 U6~U8 「장소」).
 *
 * @param placeId 장소 ID 문자열. A29 요청 {@code placeId}로 쓴다
 * @param label 칩 이름
 * @param name 장소 이름
 * @param address 도로명주소. 없으면 null
 * @param latitude WGS84 위도
 * @param longitude WGS84 경도
 */
public record MemberPlaceResponse(
    String placeId,
    String label,
    String name,
    @Nullable String address,
    double latitude,
    double longitude) {

    public static MemberPlaceResponse from(MemberPlace place) {
        return new MemberPlaceResponse(String.valueOf(place.placeId()), place.label(), place.name(), place.address(),
            place.latitude(), place.longitude());
    }
}
