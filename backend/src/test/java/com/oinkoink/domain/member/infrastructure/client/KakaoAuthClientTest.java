package com.oinkoink.domain.member.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;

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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.infrastructure.config.KakaoProperties;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

/**
 * 카카오 인가 주소 생성과 토큰 교환의 redirect_uri 선택을 가짜 카카오 서버(JDK 내장 HTTP 서버)로 본다(-335).
 */
class KakaoAuthClientTest {

    private static final String REDIRECT_URI = "https://app.example.test/auth/kakao/callback";

    private final List<String> tokenForms = new CopyOnWriteArrayList<>();
    private HttpServer server;
    private KakaoAuthClient client;

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/oauth/token", exchange -> {
            tokenForms.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            reply(exchange, "{\"access_token\":\"kakao-access\"}");
        });
        server.createContext("/v2/user/me", exchange -> reply(exchange, "{\"id\":12345}"));
        server.start();
        String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
        client = new KakaoAuthClient(new KakaoProperties(
            "https://kauth.example.test/oauth/authorize", baseUrl + "/oauth/token", baseUrl + "/v2/user/me",
            "rest-key", "", REDIRECT_URI, Duration.ofSeconds(1), Duration.ofSeconds(1)));
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    @Test
    void authorizeUrlCarriesKeyAndEncodedRedirectUri() {
        assertThat(client.createAuthorizeUrl()).isEqualTo(
            "https://kauth.example.test/oauth/authorize?client_id=rest-key"
                + "&redirect_uri=https%3A%2F%2Fapp.example.test%2Fauth%2Fkakao%2Fcallback&response_type=code");
    }

    @Test
    void tokenExchangeUsesConfiguredRedirectUriWhenOmitted() {
        assertThat(client.fetchKakaoSubject("code-1", null)).isEqualTo("12345");

        assertThat(decodedForm()).contains("redirect_uri=" + REDIRECT_URI, "code=code-1", "client_id=rest-key");
    }

    @Test
    void tokenExchangeUsesRequestedRedirectUriWhenGiven() {
        client.fetchKakaoSubject("code-1", "http://localhost:8081/auth/kakao/callback");

        assertThat(decodedForm()).contains("redirect_uri=http://localhost:8081/auth/kakao/callback");
    }

    private String decodedForm() {
        assertThat(tokenForms).hasSize(1);
        return URLDecoder.decode(tokenForms.getFirst(), StandardCharsets.UTF_8);
    }

    private static void reply(HttpExchange exchange, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(200, bytes.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }
}
