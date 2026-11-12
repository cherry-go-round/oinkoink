package com.oinkoink.domain.member.savedplace.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.savedplace.domain.CommuteStatus;
import com.oinkoink.domain.member.savedplace.infrastructure.config.TmapProperties;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

/**
 * TMAP 대중교통 경로 응답 변환과 하루 상한·캐시·실패 처리(-508)를 가짜 TMAP 서버(JDK 내장 HTTP 서버)로 본다. 응답은
 * 11/09 시험 호출 녹화본이다(강동리엔파크 11단지 → 강남역, 정선사북 → 정선군청).
 */
class TmapTransitClientTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-11-09T05:00:00Z"), ZoneId.of("Asia/Seoul"));
    private static final TransitPoint ORIGIN = new TransitPoint(37.5535409, 127.1806785);
    private static final TransitPoint DESTINATION = new TransitPoint(37.4979, 127.0276);
    private static final LocalDateTime DEPART_AT = LocalDateTime.of(2026, 11, 10, 8, 0);

    private final List<String> requestBodies = new CopyOnWriteArrayList<>();
    private final List<String> appKeys = new CopyOnWriteArrayList<>();
    private HttpServer server;

    @AfterEach
    void stopServer() {
        if (server != null) {
            server.stop(0);
        }
    }

    @Test
    void busAndSubwayRouteIsMappedToLegs() throws IOException {
        TmapTransitClient client = startClient(200, readFixture("bus-subway-route.json"), "test-only-key", 200);

        TransitRoute route = client.findFastestRoute(ORIGIN, DESTINATION, DEPART_AT);

        assertThat(route.status()).isEqualTo(CommuteStatus.OK);
        assertThat(Math.round(route.totalSeconds() / 60d)).as("11/09 시험의 67분").isEqualTo(67);
        assertThat(route.transferCount()).isEqualTo(1);
        assertThat(route.fare()).isEqualTo(1750);
        assertThat(route.legs()).extracting(TransitRoute.Leg::mode)
            .containsExactly("WALK", "BUS", "WALK", "SUBWAY", "WALK");
        TransitRoute.Leg subway = route.legs().get(3);
        assertThat(subway.routeName()).isEqualTo("수도권2호선");
        assertThat(subway.routeColor()).isEqualTo("009D3E");
        assertThat(subway.startName()).isNotBlank();
        assertThat(route.legs().getFirst().routeName()).as("도보는 노선이 없다").isNull();
        assertThat(route.legs().getFirst().startName()).isEqualTo("출발지");
        assertThat(route.legs().getLast().endName()).isEqualTo("도착지");
    }

    @Test
    void requestCarriesOnlyCoordinatesTimeAndKey() throws IOException {
        TmapTransitClient client = startClient(200, readFixture("bus-subway-route.json"), "test-only-key", 200);

        client.findFastestRoute(ORIGIN, DESTINATION, DEPART_AT);

        assertThat(appKeys).containsExactly("test-only-key");
        assertThat(requestBodies.getFirst())
            .contains("\"startX\":\"127.1806785\"", "\"startY\":\"37.5535409\"", "\"endX\":\"127.0276\"",
                "\"searchDttm\":\"202611100800\"");
    }

    @Test
    void zeroFareBecomesUnknown() throws IOException {
        TmapTransitClient client = startClient(200, readFixture("zero-fare-route.json"), "test-only-key", 200);

        TransitRoute route = client.findFastestRoute(ORIGIN, DESTINATION, DEPART_AT);

        assertThat(route.status()).isEqualTo(CommuteStatus.OK);
        assertThat(route.fare()).as("농어촌버스 0원은 무료인지 미제공인지 모른다").isNull();
    }

    @Test
    void noRouteResultCodeIsNoRoute() throws IOException {
        TmapTransitClient client = startClient(200,
            "{\"result\":{\"status\":11,\"message\":\"출발지/도착지 간 거리가 가까워서 탐색된 경로 없음\"}}",
            "test-only-key", 200);

        assertThat(client.findFastestRoute(ORIGIN, DESTINATION, DEPART_AT).status()).isEqualTo(CommuteStatus.NO_ROUTE);
    }

    @Test
    void providerErrorIsUnavailableAndNotCached() throws IOException {
        TmapTransitClient client = startClient(500, "{\"error\":{\"code\":\"INTERNAL\"}}", "test-only-key", 200);

        assertThat(client.findFastestRoute(ORIGIN, DESTINATION, DEPART_AT).status())
            .isEqualTo(CommuteStatus.UNAVAILABLE);
        client.findFastestRoute(ORIGIN, DESTINATION, DEPART_AT);

        assertThat(requestBodies).as("실패는 다시 쓰지 않는다").hasSize(2);
    }

    @Test
    void sameRouteIsCached() throws IOException {
        TmapTransitClient client = startClient(200, readFixture("bus-subway-route.json"), "test-only-key", 200);

        client.findFastestRoute(ORIGIN, DESTINATION, DEPART_AT);
        TransitRoute again = client.findFastestRoute(new TransitPoint(37.55354, 127.18068), DESTINATION, DEPART_AT);

        assertThat(again.status()).isEqualTo(CommuteStatus.OK);
        assertThat(requestBodies).as("소수 넷째 자리까지 같으면 같은 경로").hasSize(1);
    }

    @Test
    void dailyLimitStopsCalls() throws IOException {
        TmapTransitClient client = startClient(200, readFixture("bus-subway-route.json"), "test-only-key", 1);

        client.findFastestRoute(ORIGIN, DESTINATION, DEPART_AT);
        TransitRoute other = client.findFastestRoute(new TransitPoint(37.4, 126.7), DESTINATION, DEPART_AT);

        assertThat(other.status()).isEqualTo(CommuteStatus.UNAVAILABLE);
        assertThat(requestBodies).hasSize(1);
    }

    @Test
    void blankKeyDoesNotCall() throws IOException {
        TmapTransitClient client = startClient(200, readFixture("bus-subway-route.json"), "", 200);

        assertThat(client.findFastestRoute(ORIGIN, DESTINATION, DEPART_AT).status())
            .isEqualTo(CommuteStatus.UNAVAILABLE);
        assertThat(requestBodies).isEmpty();
    }

    private TmapTransitClient startClient(int status, String body, String appKey, int dailyLimit)
        throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/transit/routes", exchange -> {
            requestBodies.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            appKeys.add(exchange.getRequestHeaders().getFirst("appKey"));
            reply(exchange, status, body);
        });
        server.start();
        String uri = "http://127.0.0.1:" + server.getAddress().getPort() + "/transit/routes";
        return new TmapTransitClient(new TmapProperties(uri, appKey, dailyLimit, Duration.ofSeconds(2),
            Duration.ofSeconds(5), Duration.ofMinutes(10)), CLOCK);
    }

    private static String readFixture(String name) throws IOException {
        try (InputStream stream = TmapTransitClientTest.class.getResourceAsStream("/tmap/" + name)) {
            assertThat(stream).isNotNull();
            return new String(stream.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static void reply(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }
}
