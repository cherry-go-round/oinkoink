package com.oinkoink.domain.member.savedplace.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 장소 검색 결과(명세 U10). 카카오가 준 순서이고 최대 10개다. 결과가 없으면 빈 목록이다.
 *
 * @param places 검색된 장소
 */
public record PlaceSearchResponse(List<Candidate> places) {

    /**
     * 검색된 장소 하나. 고르면 FE가 이 값으로 U7(장소 추가)을 부른다.
     *
     * @param name 장소 이름
     * @param address 도로명주소(없으면 지번). 둘 다 없으면 null
     * @param latitude WGS84 위도
     * @param longitude WGS84 경도
     * @param category 분류 이름(예: 지하철역). 없으면 null
     */
    public record Candidate(
        String name,
        @Nullable String address,
        double latitude,
        double longitude,
        @Nullable String category) {
    }
}
