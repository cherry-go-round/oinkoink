package com.oinkoink.domain.member.savedplace.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.savedplace.application.dto.request.CommuteServiceRequest;
import com.oinkoink.domain.member.savedplace.application.dto.response.CommuteResponse;
import com.oinkoink.domain.member.savedplace.application.exception.CommuteRateLimitedException;
import com.oinkoink.domain.member.savedplace.domain.CommuteStatus;
import com.oinkoink.domain.member.savedplace.domain.SavedPlace;
import com.oinkoink.domain.member.savedplace.infrastructure.client.TmapTransitClient;
import com.oinkoink.domain.member.savedplace.infrastructure.client.TransitPoint;
import com.oinkoink.domain.member.savedplace.infrastructure.client.TransitRoute;

/**
 * 출퇴근 경로의 출발 시각(다음 평일), 칸 조립(분 반올림·실패 칸), 회원별 분당 한도(-508).
 */
class CommuteServiceTest {

    /** 2026-11-13 금요일 14:00 KST */
    private static final Clock FRIDAY = Clock.fixed(Instant.parse("2026-11-13T05:00:00Z"), ZoneId.of("Asia/Seoul"));
    private static final SavedPlace OFFICE = new SavedPlace(12L, "직장", "역삼역", null, 37.5006, 127.0364);

    private final SavedPlaceService placeService = mock(SavedPlaceService.class);
    private final TmapTransitClient transitClient = mock(TmapTransitClient.class);
    private final CommuteService service = new CommuteService(placeService, transitClient, FRIDAY);

    @Test
    void departAtIsNextWeekday() {
        assertThat(service.findNextWeekday(LocalTime.of(8, 0))).as("금요일 다음 평일은 월요일")
            .isEqualTo(LocalDateTime.of(2026, 11, 16, 8, 0));
    }

    @Test
    void itemsFollowOriginOrderAndRoundMinutes() {
        when(placeService.getPlace(1L, "12")).thenReturn(OFFICE);
        TransitRoute route = new TransitRoute(CommuteStatus.OK, 1620, 0, 470, 1550, List.of(
            new TransitRoute.Leg("WALK", 170, null, null, "출발지", "건대입구역"),
            new TransitRoute.Leg("SUBWAY", 1090, "수도권2호선", "009D3E", "건대입구역", "역삼역")));
        when(transitClient.findFastestRoute(eq(new TransitPoint(37.4, 126.7)), any(), any())).thenReturn(route);
        when(transitClient.findFastestRoute(eq(new TransitPoint(37.5, 127.1)), any(), any()))
            .thenReturn(TransitRoute.noRoute());

        CommuteResponse response = service.findCommutes(1L, new CommuteServiceRequest("12", null, List.of(
            new CommuteServiceRequest.Origin("a", 37.4, 126.7),
            new CommuteServiceRequest.Origin("b", 37.5, 127.1))));

        assertThat(response.provider()).isEqualTo("TMAP");
        assertThat(response.departAt().toString()).isEqualTo("2026-11-16T08:00+09:00");
        assertThat(response.place()).isEqualTo(new CommuteResponse.Place("12", "직장", "역삼역"));
        CommuteResponse.Item first = response.items().getFirst();
        assertThat(first.key()).isEqualTo("a");
        assertThat(first.totalMinutes()).isEqualTo(27);
        assertThat(first.walkMinutes()).as("470초는 8분").isEqualTo(8);
        assertThat(first.fare()).isEqualTo(1550);
        assertThat(first.legs()).extracting(CommuteResponse.Leg::minutes).containsExactly(3, 18);
        CommuteResponse.Item second = response.items().get(1);
        assertThat(second.key()).isEqualTo("b");
        assertThat(second.status()).isEqualTo(CommuteStatus.NO_ROUTE);
        assertThat(second.totalMinutes()).isNull();
        assertThat(second.legs()).isEmpty();
    }

    @Test
    void twentyFirstRequestInAMinuteIsRejected() {
        when(placeService.getPlace(1L, "12")).thenReturn(OFFICE);
        when(transitClient.findFastestRoute(any(), any(), any())).thenReturn(TransitRoute.unavailable());
        CommuteServiceRequest request = new CommuteServiceRequest("12", LocalTime.of(9, 0),
            List.of(new CommuteServiceRequest.Origin("a", 37.4, 126.7)));

        for (int i = 0; i < CommuteService.REQUESTS_PER_MINUTE; i++) {
            service.findCommutes(1L, request);
        }

        assertThatThrownBy(() -> service.findCommutes(1L, request)).isInstanceOf(CommuteRateLimitedException.class);
        when(placeService.getPlace(2L, "12")).thenReturn(OFFICE);
        assertThat(service.findCommutes(2L, new CommuteServiceRequest("12", null, List.of())).items())
            .as("다른 회원은 따로 센다").isEmpty();
    }
}
