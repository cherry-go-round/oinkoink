package com.oinkoink.domain.member.savedplace.application;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.member.savedplace.application.dto.request.CommuteServiceRequest;
import com.oinkoink.domain.member.savedplace.application.dto.response.CommuteResponse;
import com.oinkoink.domain.member.savedplace.application.exception.CommuteRateLimitedException;
import com.oinkoink.domain.member.savedplace.domain.CommuteStatus;
import com.oinkoink.domain.member.savedplace.domain.SavedPlace;
import com.oinkoink.domain.member.savedplace.infrastructure.client.TmapTransitClient;
import com.oinkoink.domain.member.savedplace.infrastructure.client.TransitPoint;
import com.oinkoink.domain.member.savedplace.infrastructure.client.TransitRoute;

/**
 * 단지·매물에서 내 장소까지 대중교통 출퇴근 경로(명세 A29, -508).
 *
 * <p>도착 좌표는 저장한 장소(U6~U9)에서 읽고, 출발점마다 제공사(TMAP)를 동시에 부른다. 출근 시간대 경로를 보려고
 * 오늘 뒤 가장 가까운 평일의 출발 시각으로 찾는다. 회원별 요청은 분당 정해진 횟수까지만 받는다.
 */
@Service
public class CommuteService {

    static final String PROVIDER = "TMAP";
    static final LocalTime DEFAULT_DEPART_AT = LocalTime.of(8, 0);
    static final int REQUESTS_PER_MINUTE = 20;
    private static final long RATE_WINDOW_SECONDS = 60;

    private final SavedPlaceService savedPlaceService;
    private final TmapTransitClient transitClient;
    private final Clock clock;
    private final Map<Long, Deque<Instant>> recentRequests = new ConcurrentHashMap<>();

    public CommuteService(SavedPlaceService savedPlaceService, TmapTransitClient transitClient, Clock clock) {
        this.savedPlaceService = savedPlaceService;
        this.transitClient = transitClient;
        this.clock = clock;
    }

    /**
     * 출발점마다 내 장소까지 가장 빠른 경로.
     *
     * @throws CommuteRateLimitedException 회원별 분당 요청 한도를 넘었을 때
     * @throws com.oinkoink.domain.member.savedplace.domain.SavedPlaceNotFoundException 없거나 남의 장소일 때
     */
    public CommuteResponse findCommutes(long memberId, CommuteServiceRequest request) {
        checkRateLimit(memberId);
        SavedPlace place = savedPlaceService.getPlace(memberId, request.placeId());
        LocalDateTime departAt = findNextWeekday(
            request.departAt() == null ? DEFAULT_DEPART_AT : request.departAt());
        TransitPoint destination = new TransitPoint(place.latitude(), place.longitude());
        List<TransitRoute> routes = findRoutes(request.origins(), destination, departAt);

        List<CommuteResponse.Item> items = new ArrayList<>();
        for (int i = 0; i < routes.size(); i++) {
            items.add(toItem(request.origins().get(i).key(), routes.get(i)));
        }
        return new CommuteResponse(
            PROVIDER,
            departAt.atZone(clock.getZone()).toOffsetDateTime(),
            new CommuteResponse.Place(String.valueOf(place.placeId()), place.label(), place.name()),
            List.copyOf(items));
    }

    /** 출발점마다 제공사를 동시에 부른다. 한 칸이 실패해도 다른 칸은 그대로다 */
    private List<TransitRoute> findRoutes(List<CommuteServiceRequest.Origin> origins, TransitPoint destination,
        LocalDateTime departAt) {
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<TransitRoute>> futures = origins.stream()
                .map(origin -> executor.submit(() -> transitClient.findFastestRoute(
                    new TransitPoint(origin.latitude(), origin.longitude()), destination, departAt)))
                .toList();
            return futures.stream().map(CommuteService::joinRoute).toList();
        }
    }

    private static TransitRoute joinRoute(Future<TransitRoute> future) {
        try {
            return future.get();
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return TransitRoute.unavailable();
        } catch (ExecutionException exception) {
            return TransitRoute.unavailable();
        }
    }

    /** 오늘 뒤 가장 가까운 평일의 그 시각. 주말·심야 운행 차이를 피한다 */
    LocalDateTime findNextWeekday(LocalTime time) {
        LocalDate date = LocalDate.now(clock).plusDays(1);
        while (date.getDayOfWeek() == DayOfWeek.SATURDAY || date.getDayOfWeek() == DayOfWeek.SUNDAY) {
            date = date.plusDays(1);
        }
        return LocalDateTime.of(date, time);
    }

    /** 최근 1분 동안의 요청 수를 회원별로 센다. 서버를 다시 띄우면 처음부터 센다 */
    private void checkRateLimit(long memberId) {
        Instant now = clock.instant();
        Instant windowStart = now.minusSeconds(RATE_WINDOW_SECONDS);
        Deque<Instant> times = recentRequests.computeIfAbsent(memberId, id -> new ArrayDeque<>());
        synchronized (times) {
            while (!times.isEmpty() && !times.peekFirst().isAfter(windowStart)) {
                times.pollFirst();
            }
            if (times.size() >= REQUESTS_PER_MINUTE) {
                throw new CommuteRateLimitedException();
            }
            times.addLast(now);
        }
    }

    private static CommuteResponse.Item toItem(String key, TransitRoute route) {
        if (route.status() != CommuteStatus.OK) {
            return new CommuteResponse.Item(key, route.status(), null, null, null, null, List.of());
        }
        List<CommuteResponse.Leg> legs = route.legs().stream()
            .map(leg -> new CommuteResponse.Leg(leg.mode(), toMinutes(leg.seconds()), leg.routeName(),
                leg.routeColor(), leg.startName(), leg.endName()))
            .toList();
        return new CommuteResponse.Item(key, CommuteStatus.OK, toMinutes(route.totalSeconds()),
            route.transferCount(), toMinutes(route.walkSeconds()), route.fare(), legs);
    }

    private static int toMinutes(int seconds) {
        return (int) Math.round(seconds / 60d);
    }
}
