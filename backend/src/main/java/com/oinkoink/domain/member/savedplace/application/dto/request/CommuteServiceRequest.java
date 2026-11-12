package com.oinkoink.domain.member.savedplace.application.dto.request;

import java.time.LocalTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 출퇴근 경로 요청(명세 A29). HTTP 요청에서 형식 검증을 마친 값을 그대로 옮겨 받는다.
 *
 * @param placeId 도착 장소 ID(U6 {@code placeId})
 * @param departAt 출발 시각. null이면 08:00
 * @param origins 출발점 1~10개, 응답 순서
 */
public record CommuteServiceRequest(
    String placeId,
    @Nullable LocalTime departAt,
    List<Origin> origins) {

    /**
     * 출발점 하나.
     *
     * @param key FE가 정하는 구분값. 응답에 그대로 돌려준다
     * @param latitude WGS84 위도
     * @param longitude WGS84 경도
     */
    public record Origin(String key, double latitude, double longitude) {
    }
}
