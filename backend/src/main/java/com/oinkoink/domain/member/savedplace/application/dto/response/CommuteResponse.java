package com.oinkoink.domain.member.savedplace.application.dto.response;

import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.savedplace.domain.CommuteStatus;

/**
 * 출퇴근 경로(명세 A29). 출발점마다 칸 하나이고 요청 순서 그대로다. 칸마다 실패할 수 있어 {@code status}로 알린다.
 *
 * @param provider 경로 출처. FE가 「대중교통 정보: TMAP」으로 표시한다
 * @param departAt 실제로 찾은 출발 시각(오늘 뒤 가장 가까운 평일)
 * @param place 도착 장소
 * @param items 출발점별 경로
 */
public record CommuteResponse(
    String provider,
    OffsetDateTime departAt,
    Place place,
    List<Item> items) {

    /**
     * 도착 장소(U6과 같은 값).
     *
     * @param placeId 장소 ID 문자열
     * @param label 칩 이름. 카드 문장 「직장까지 27분 걸려요」에 쓴다
     * @param name 장소 이름
     */
    public record Place(String placeId, String label, String name) {
    }

    /**
     * 출발점 하나의 경로. {@code status}가 OK가 아니면 숫자 칸은 null, 구간은 빈 목록이다.
     *
     * @param key 요청의 출발점 구분값 그대로
     * @param status OK·NO_ROUTE·UNAVAILABLE
     * @param totalMinutes 총 소요 시간(분, 반올림)
     * @param transferCount 환승 횟수
     * @param walkMinutes 총 도보 시간(분, 반올림)
     * @param fare 요금(원). 모르거나 제공사가 0원으로 주면 null
     * @param legs 구간 순서
     */
    public record Item(
        String key,
        CommuteStatus status,
        @Nullable Integer totalMinutes,
        @Nullable Integer transferCount,
        @Nullable Integer walkMinutes,
        @Nullable Integer fare,
        List<Leg> legs) {
    }

    /**
     * 구간 하나. 구간 막대(분 비율)와 구간 목록에 쓴다.
     *
     * @param mode 수단(WALK·BUS·SUBWAY·EXPRESSBUS·TRAIN 등 제공사 값 그대로)
     * @param minutes 구간 시간(분, 반올림)
     * @param routeName 노선 이름. 도보는 null
     * @param routeColor 노선 색(16진수 6자리, # 없음). 없으면 null
     * @param startName 구간 시작 이름(정류장·역, 첫 구간은 「출발지」)
     * @param endName 구간 끝 이름(마지막 구간은 「도착지」)
     */
    public record Leg(
        String mode,
        int minutes,
        @Nullable String routeName,
        @Nullable String routeColor,
        @Nullable String startName,
        @Nullable String endName) {
    }
}
