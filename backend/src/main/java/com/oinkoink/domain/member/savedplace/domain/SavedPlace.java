package com.oinkoink.domain.member.savedplace.domain;

import org.jspecify.annotations.Nullable;

/**
 * 회원이 저장한 장소 하나(명세 U6~U9). 출퇴근 경로(A29)의 도착점이다.
 *
 * @param placeId 장소 내부 키
 * @param label 칩 이름(「직장」·「학교」 또는 회원이 쓴 이름). 회원 안에서 겹치지 않는다
 * @param name 장소 이름(장소 검색 결과)
 * @param address 도로명주소. 표시용이며 경로 제공사에 보내지 않는다
 * @param latitude WGS84 위도
 * @param longitude WGS84 경도
 */
public record SavedPlace(
    long placeId,
    String label,
    String name,
    @Nullable String address,
    double latitude,
    double longitude) {

    /** 국내 좌표인지(위도 33~39, 경도 124~132). 경로 제공사(TMAP)가 국내만 지원해 이 범위만 저장한다 */
    public static boolean isDomestic(double latitude, double longitude) {
        return latitude >= 33 && latitude <= 39 && longitude >= 124 && longitude <= 132;
    }
}
