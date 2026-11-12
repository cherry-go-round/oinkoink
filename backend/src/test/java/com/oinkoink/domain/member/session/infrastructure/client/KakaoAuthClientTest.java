package com.oinkoink.domain.member.session.infrastructure.client;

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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.session.infrastructure.config.KakaoProperties;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

/**
 * 카카오 인가 주소 생성과 토큰 교환의 redirect_uri 선택(-335), 앱 SDK 액세스 토큰의 앱 ID 검증(-575)을
 * 가짜 카카오 서버(JDK 내장 HTTP 서버)로 본다.
 */
class KakaoAuthClientTest {

    private static final String REDIRECT_URI = "https://app.example.test/auth/kakao/callback";
    private static final long APP_ID = 1234L;

    private final List<String> tokenForms = new CopyOnWriteArrayList<>();
    private final List<String> tokenInfoAuthorizations = new CopyOnWriteArrayList<>();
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
        // 토큰 값으로 카카오의 응답을 고른다: 우리 앱 토큰·다른 앱 토큰·만료 토큰(401)·카카오 장애(500)
        server.createContext("/v1/user/access_token_info", exchange -> {
            String authorization = exchange.getRequestHeaders().getFirst("Authorization");
            tokenInfoAuthorizations.add(authorization);
            switch (authorization) {
                case "Bearer our-app-token" ->
                    reply(exchange, 200, "{\"id\":12345,\"expires_in\":7199,\"app_id\":" + APP_ID + "}");
                case "Bearer other-app-token" ->
                    reply(exchange, 200, "{\"id\":12345,\"expires_in\":7199,\"app_id\":9999}");
                case "Bearer expired-token" ->
                    reply(exchange, 401, "{\"code\":-401,\"msg\":\"InvalidTokenException\"}");
                default -> reply(exchange, 500, "{\"code\":-1,\"msg\":\"internal error\"}");
            }
        });
        server.start();
        String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
        client = new KakaoAuthClient(new KakaoProperties(
            "https://kauth.example.test/oauth/authorize", baseUrl + "/oauth/token", baseUrl + "/v2/user/me",
            baseUrl + "/v1/user/access_token_info", APP_ID, "rest-key", "", REDIRECT_URI,
            Duration.ofSeconds(1), Duration.ofSeconds(1)));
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

    @Test
    void ourAppAccessTokenGivesKakaoSubject() {
        assertThat(client.fetchKakaoSubjectByAccessToken("our-app-token")).isEqualTo("12345");

        assertThat(tokenInfoAuthorizations).containsExactly("Bearer our-app-token");
    }

    @Test
    void otherAppAccessTokenIsRejectedAsInvalidGrant() {
        assertThatThrownBy(() -> client.fetchKakaoSubjectByAccessToken("other-app-token"))
            .isInstanceOfSatisfying(KakaoApiException.class,
                exception -> assertThat(exception.getReason()).isEqualTo(KakaoApiException.Reason.INVALID_GRANT));
    }

    @Test
    void expiredAccessTokenIsRejectedAsInvalidGrant() {
        assertThatThrownBy(() -> client.fetchKakaoSubjectByAccessToken("expired-token"))
            .isInstanceOfSatisfying(KakaoApiException.class,
                exception -> assertThat(exception.getReason()).isEqualTo(KakaoApiException.Reason.INVALID_GRANT));
    }

    @Test
    void kakaoServerErrorOnTokenInfoIsUnavailable() {
        assertThatThrownBy(() -> client.fetchKakaoSubjectByAccessToken("any-token"))
            .isInstanceOfSatisfying(KakaoApiException.class,
                exception -> assertThat(exception.getReason()).isEqualTo(KakaoApiException.Reason.UNAVAILABLE));
    }

    private String decodedForm() {
        assertThat(tokenForms).hasSize(1);
        return URLDecoder.decode(tokenForms.getFirst(), StandardCharsets.UTF_8);
    }

    private static void reply(HttpExchange exchange, String body) throws IOException {
        reply(exchange, 200, body);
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
