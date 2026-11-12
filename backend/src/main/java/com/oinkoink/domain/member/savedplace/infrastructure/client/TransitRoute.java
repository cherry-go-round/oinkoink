package com.oinkoink.domain.member.savedplace.infrastructure.client;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.savedplace.domain.CommuteStatus;

/**
 * 제공사가 준 가장 빠른 대중교통 경로 하나. 시간은 제공사 단위(초) 그대로다.
 *
 * @param status 경로를 찾았는지. OK가 아니면 나머지 값은 0과 빈 목록이다
 * @param totalSeconds 총 소요 시간
 * @param transferCount 환승 횟수
 * @param walkSeconds 총 도보 시간
 * @param fare 요금(원). 제공사가 주지 않았거나 0원이면 null(무료 노선과 요금 미제공을 구별할 수 없다)
 * @param legs 구간 순서
 */
public record TransitRoute(
    CommuteStatus status,
    int totalSeconds,
    int transferCount,
    int walkSeconds,
    @Nullable Integer fare,
    List<Leg> legs) {

    public static TransitRoute unavailable() {
        return new TransitRoute(CommuteStatus.UNAVAILABLE, 0, 0, 0, null, List.of());
    }

    public static TransitRoute noRoute() {
        return new TransitRoute(CommuteStatus.NO_ROUTE, 0, 0, 0, null, List.of());
    }

    /**
     * 구간 하나.
     *
     * @param mode 수단(제공사 값 그대로: WALK·BUS·SUBWAY·EXPRESSBUS·TRAIN 등)
     * @param seconds 구간 시간
     * @param routeName 노선 이름. 도보는 null
     * @param routeColor 노선 색(16진수 6자리). 없으면 null
     * @param startName 구간 시작 이름
     * @param endName 구간 끝 이름
     */
    public record Leg(
        String mode,
        int seconds,
        @Nullable String routeName,
        @Nullable String routeColor,
        @Nullable String startName,
        @Nullable String endName) {
    }
}
