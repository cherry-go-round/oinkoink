package com.oinkoink.domain.member.savedplace.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.savedplace.infrastructure.config.KakaoLocalProperties;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

/**
 * 카카오 로컬 키워드 검색 변환과 실패 처리(-627)를 가짜 카카오 서버(JDK 내장 HTTP 서버)로 본다. 응답 모양은 11/10 「역삼역」
 * 실제 검색 결과를 줄인 것이다.
 */
class KakaoLocalClientTest {

    private static final String RESPONSE = """
        {"meta": {"total_count": 668, "pageable_count": 43, "is_end": false},
         "documents": [
          {"place_name": "역삼역 2호선", "road_address_name": "서울 강남구 테헤란로 지하 156",
           "address_name": "서울 강남구 역삼동 804", "x": "127.03646946847", "y": "37.5006744185994",
           "category_group_name": "지하철역"},
          {"place_name": "역삼동 어딘가", "road_address_name": "", "address_name": "서울 강남구 역삼동 1",
           "x": "127.03", "y": "37.50", "category_group_name": ""},
          {"place_name": "좌표 없는 곳", "road_address_name": "", "address_name": "", "x": "", "y": "",
           "category_group_name": ""}]}
        """;

    private final List<String> queries = new CopyOnWriteArrayList<>();
    private final List<String> authorizations = new CopyOnWriteArrayList<>();
    private HttpServer server;

    @AfterEach
    void stopServer() {
        if (server != null) {
            server.stop(0);
        }
    }

    @Test
    void documentsAreMappedAndThoseWithoutCoordinatesAreDropped() throws IOException {
        KakaoLocalClient client = startClient(200, RESPONSE, "test-only-key");

        List<KakaoLocalClient.KakaoPlace> places = client.searchKeyword("역삼역");

        assertThat(places).hasSize(2);
        assertThat(places.getFirst()).isEqualTo(new KakaoLocalClient.KakaoPlace(
            "역삼역 2호선", "서울 강남구 테헤란로 지하 156", 37.5006744185994, 127.03646946847, "지하철역"));
        assertThat(places.get(1).address()).as("도로명이 없으면 지번").isEqualTo("서울 강남구 역삼동 1");
        assertThat(places.get(1).category()).isNull();
        assertThat(queries).containsExactly("query=역삼역&size=" + KakaoLocalClient.RESULT_SIZE);
        assertThat(authorizations).containsExactly("KakaoAK test-only-key");
    }

    @Test
    void providerErrorThrows() throws IOException {
        KakaoLocalClient client = startClient(500, "{\"errorType\":\"InternalError\"}", "test-only-key");

        assertThatThrownBy(() -> client.searchKeyword("역삼역")).isInstanceOf(KakaoLocalException.class);
    }

    @Test
    void blankKeyThrowsWithoutCalling() throws IOException {
        KakaoLocalClient client = startClient(200, RESPONSE, "");

        assertThatThrownBy(() -> client.searchKeyword("역삼역")).isInstanceOf(KakaoLocalException.class);
        assertThat(queries).isEmpty();
    }

    private KakaoLocalClient startClient(int status, String body, String key) throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/v2/local/search/keyword.json", exchange -> {
            queries.add(URLDecoder.decode(exchange.getRequestURI().getRawQuery(), StandardCharsets.UTF_8));
            authorizations.add(exchange.getRequestHeaders().getFirst("Authorization"));
            reply(exchange, status, body);
        });
        server.start();
        String uri = "http://127.0.0.1:" + server.getAddress().getPort() + "/v2/local/search/keyword.json";
        return new KakaoLocalClient(new KakaoLocalProperties(uri, key, Duration.ofSeconds(2), Duration.ofSeconds(5)));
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
