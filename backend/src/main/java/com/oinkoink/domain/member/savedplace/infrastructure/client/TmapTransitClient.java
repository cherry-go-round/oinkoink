package com.oinkoink.domain.member.savedplace.infrastructure.client;

import java.net.http.HttpClient;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.StreamSupport;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.oinkoink.domain.member.savedplace.domain.CommuteStatus;
import com.oinkoink.domain.member.savedplace.infrastructure.config.TmapProperties;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * TMAP 대중교통 전체 경로({@code POST /transit/routes}) 클라이언트(-508). 출발·도착 좌표와 출발 시각만 보내고, 결과 중
 * 가장 빠른 경로를 돌려준다.
 *
 * <p>예산을 지키려고 하루(KST) 호출 수를 세고 상한을 넘으면 부르지 않는다. 같은 좌표·시각은 정해진 시간 동안 결과를
 * 다시 쓴다(경로 없음 포함, 실패는 다시 쓰지 않는다). 제공사 오류·시간 초과·키 없음은 예외 대신 UNAVAILABLE로 돌려준다.
 * 좌표는 개인 장소일 수 있어 로그에 남기지 않는다.
 */
public class TmapTransitClient {

    private static final Logger log = LoggerFactory.getLogger(TmapTransitClient.class);
    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final DateTimeFormatter SEARCH_TIME = DateTimeFormatter.ofPattern("yyyyMMddHHmm");
    /** 제공사가 경로를 여러 개 주게 해 그중 가장 빠른 것을 고른다 */
    private static final int ROUTE_COUNT = 5;
    /** 경로가 없을 때 제공사가 주는 결과 코드(출발·도착이 너무 가까움, 주변 정류장 없음 등) */
    private static final int NO_ROUTE_MIN_STATUS = 11;
    private static final int NO_ROUTE_MAX_STATUS = 14;
    /** 캐시 키의 좌표 자릿수(소수 넷째 자리, 약 10m) */
    private static final double KEY_SCALE = 10_000d;

    private final TmapProperties properties;
    private final Clock clock;
    private final RestClient restClient;
    private final Map<RouteKey, CachedRoute> cache = new ConcurrentHashMap<>();
    private @Nullable LocalDate callDate;
    private int callCount;

    public TmapTransitClient(TmapProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
        HttpClient httpClient = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(properties.connectTimeout())
            .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(properties.readTimeout());
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
    }

    /**
     * 출발점에서 도착점까지 가장 빠른 대중교통 경로.
     *
     * @param origin 출발 좌표
     * @param destination 도착 좌표
     * @param departAt 출발 시각(KST)
     * @return 경로. 구하지 못하면 UNAVAILABLE, 제공사가 경로가 없다고 하면 NO_ROUTE
     */
    public TransitRoute findFastestRoute(TransitPoint origin, TransitPoint destination, LocalDateTime departAt) {
        RouteKey key = RouteKey.of(origin, destination, departAt);
        Instant now = clock.instant();
        CachedRoute cached = cache.get(key);
        if (cached != null && cached.expiresAt().isAfter(now)) {
            return cached.route();
        }
        if (!StringUtils.hasText(properties.appKey()) || !tryAcquireCall()) {
            return TransitRoute.unavailable();
        }
        TransitRoute route = fetchRoute(origin, destination, departAt);
        if (route.status() != CommuteStatus.UNAVAILABLE) {
            cache.put(key, new CachedRoute(route, now.plus(properties.cacheTtl())));
        }
        return route;
    }

    /** 오늘 호출 수가 상한 안이면 하나를 세고 true. 날짜가 바뀌면 다시 센다 */
    private synchronized boolean tryAcquireCall() {
        LocalDate today = LocalDate.now(clock);
        if (!today.equals(callDate)) {
            callDate = today;
            callCount = 0;
        }
        if (callCount >= properties.dailyCallLimit()) {
            return false;
        }
        callCount++;
        return true;
    }

    private TransitRoute fetchRoute(TransitPoint origin, TransitPoint destination, LocalDateTime departAt) {
        Map<String, Object> body = Map.of(
            "startX", String.valueOf(origin.longitude()),
            "startY", String.valueOf(origin.latitude()),
            "endX", String.valueOf(destination.longitude()),
            "endY", String.valueOf(destination.latitude()),
            "count", ROUTE_COUNT,
            "lang", 0,
            "format", "json",
            "searchDttm", departAt.format(SEARCH_TIME));
        try {
            String response = restClient.post()
                .uri(properties.transitUri())
                .header("appKey", properties.appKey())
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.APPLICATION_JSON)
                .body(MAPPER.writeValueAsString(body))
                .retrieve()
                .body(String.class);
            return response == null ? TransitRoute.unavailable() : parseRoute(response);
        } catch (RestClientException | JacksonException exception) {
            // 좌표는 개인 장소일 수 있어 남기지 않는다
            log.warn("TMAP 대중교통 경로를 받지 못함: {}", exception.getClass().getSimpleName());
            return TransitRoute.unavailable();
        }
    }

    /** 제공사 응답 → 가장 빠른 경로. 결과 코드 11~14는 경로 없음이다 */
    static TransitRoute parseRoute(String response) {
        JsonNode root = MAPPER.readTree(response);
        JsonNode result = root.path("result");
        if (result.has("status")) {
            int status = result.path("status").asInt();
            return status >= NO_ROUTE_MIN_STATUS && status <= NO_ROUTE_MAX_STATUS
                ? TransitRoute.noRoute()
                : TransitRoute.unavailable();
        }
        JsonNode itineraries = root.path("metaData").path("plan").path("itineraries");
        return StreamSupport.stream(itineraries.spliterator(), false)
            .min(Comparator.comparingInt(itinerary -> itinerary.path("totalTime").asInt(Integer.MAX_VALUE)))
            .map(TmapTransitClient::mapItinerary)
            .orElseGet(TransitRoute::noRoute);
    }

    private static TransitRoute mapItinerary(JsonNode itinerary) {
        List<TransitRoute.Leg> legs = new ArrayList<>();
        for (JsonNode leg : itinerary.path("legs")) {
            legs.add(new TransitRoute.Leg(
                leg.path("mode").asString(""),
                leg.path("sectionTime").asInt(0),
                readText(leg.path("route")),
                readText(leg.path("routeColor")),
                readText(leg.path("start").path("name")),
                readText(leg.path("end").path("name"))));
        }
        int fare = itinerary.path("fare").path("regular").path("totalFare").asInt(0);
        return new TransitRoute(
            CommuteStatus.OK,
            itinerary.path("totalTime").asInt(0),
            itinerary.path("transferCount").asInt(0),
            itinerary.path("totalWalkTime").asInt(0),
            fare > 0 ? fare : null,
            List.copyOf(legs));
    }

    private static @Nullable String readText(JsonNode node) {
        if (node.isMissingNode() || node.isNull()) {
            return null;
        }
        String text = node.asString("");
        return text.isBlank() ? null : text;
    }

    /** 캐시 키. 좌표는 소수 넷째 자리로 반올림한다 */
    private record RouteKey(long originLat, long originLng, long destinationLat, long destinationLng,
        LocalDateTime departAt) {

        static RouteKey of(TransitPoint origin, TransitPoint destination, LocalDateTime departAt) {
            return new RouteKey(scale(origin.latitude()), scale(origin.longitude()), scale(destination.latitude()),
                scale(destination.longitude()), departAt);
        }

        private static long scale(double value) {
            return Math.round(value * KEY_SCALE);
        }
    }

    private record CachedRoute(TransitRoute route, Instant expiresAt) {
    }
}
