package com.oinkoink.domain.member.savedplace.infrastructure.client;

/**
 * 경로의 출발·도착 좌표(WGS84). 제공사에는 이 좌표만 보낸다.
 *
 * @param latitude 위도
 * @param longitude 경도
 */
public record TransitPoint(double latitude, double longitude) {
}
