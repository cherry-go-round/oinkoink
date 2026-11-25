package com.oinkoink.domain.notification.delivery.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.oinkoink.domain.notification.delivery.application.PushGateway.Message;
import com.oinkoink.domain.notification.delivery.application.PushGateway.Result;
import com.oinkoink.domain.notification.delivery.application.PushGateway.Status;
import com.oinkoink.domain.notification.delivery.application.PushNotification;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class ExpoPushGatewayTest {
    private final JsonMapper mapper = JsonMapper.builder().build();
    private final LinkedBlockingQueue<CapturedRequest> requests = new LinkedBlockingQueue<>();
    private HttpServer server;
    private ExpoPushGateway gateway;
    private volatile StubResponse response;

    @BeforeEach
    void startProvider() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::respond);
        server.start();
        URI provider = URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/push/");
        gateway = new ExpoPushGateway(mapper, "test-token", provider);
    }

    @AfterEach
    void stopProvider() {
        server.stop(0);
    }

    @Test
    void mapsEachTicketToItsMessage() throws InterruptedException {
        response = new StubResponse(200, """
            {"data":[{"status":"ok","id":"ticket-first"},
                {"status":"error","details":{"error":"DeviceNotRegistered"}},
                {"status":"error","details":{"error":"MessageRateExceeded"}}]}
            """);

        assertThat(gateway.sendBatch(List.of(message("first"), message("second"), message("third"))))
            .containsExactly(new Result(Status.ACCEPTED, "ticket-first"),
                new Result(Status.INVALID_DEVICE, "DeviceNotRegistered"),
                new Result(Status.RETRY, "MessageRateExceeded"));
        CapturedRequest request = requests.poll(1, TimeUnit.SECONDS);
        assertThat(request).isNotNull();
        assertThat(request.path()).isEqualTo("/push/send");
        assertThat(request.authorization()).isEqualTo("Bearer test-token");
        assertThat(request.payload().isArray()).isTrue();
        assertThat(request.payload().path(0).path("to").asString()).isEqualTo("first");
        assertThat(request.payload().path(1).path("to").asString()).isEqualTo("second");
        assertThat(request.payload().path(2).path("to").asString()).isEqualTo("third");
        assertThat(request.payload().path(0).path("data").path("type").asString()).isEqualTo("DOCUMENT_DEADLINE");
        assertThat(requests).isEmpty();
    }

    @Test
    void keepsSingleSendAndReceiptPayloadsCompatible() throws InterruptedException {
        response = new StubResponse(200, "{\"data\":{\"status\":\"ok\",\"id\":\"ticket\"}}");
        assertThat(gateway.sendBatch(List.of(message("first")))).containsExactly(new Result(Status.ACCEPTED, "ticket"));
        CapturedRequest send = requests.poll(1, TimeUnit.SECONDS);
        assertThat(send).isNotNull();
        assertThat(send.payload().path("to").asString()).isEqualTo("first");

        response = new StubResponse(200, "{\"data\":{\"ticket\":{\"status\":\"ok\"}}}");
        assertThat(gateway.receipt("ticket")).isEqualTo(new Result(Status.DELIVERED, "OK"));
        CapturedRequest receipt = requests.poll(1, TimeUnit.SECONDS);
        assertThat(receipt).isNotNull();
        assertThat(receipt.path()).isEqualTo("/push/getReceipts");
        assertThat(receipt.payload().path("ids").path(0).asString()).isEqualTo("ticket");
    }

    @ParameterizedTest
    @CsvSource({"400, FAILED", "429, RETRY", "503, RETRY"})
    void classifiesWholeRequestFailure(int httpStatus, Status status) {
        response = new StubResponse(httpStatus, "{}");
        Result failed = new Result(status, "HTTP_" + httpStatus);

        assertThat(gateway.sendBatch(List.of(message("first"), message("second")))).containsExactly(failed, failed);
        assertThat(requests).hasSize(1);
    }

    @Test
    void retriesWhenTicketsCannotBeMatchedToMessages() {
        response = new StubResponse(200, "{\"data\":[{\"status\":\"ok\",\"id\":\"ambiguous\"}]}");
        Result retry = new Result(Status.RETRY, "TICKET_COUNT_MISMATCH");

        assertThat(gateway.sendBatch(List.of(message("first"), message("second")))).containsExactly(retry, retry);
    }

    private void respond(HttpExchange exchange) throws IOException {
        try (exchange) {
            requests.add(new CapturedRequest(exchange.getRequestURI().getPath(),
                exchange.getRequestHeaders().getFirst("Authorization"),
                mapper.readTree(exchange.getRequestBody().readAllBytes())));
            StubResponse current = response;
            byte[] body = current.body().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(current.status(), body.length);
            exchange.getResponseBody().write(body);
        }
    }

    private static Message message(String token) {
        return new Message(token, new PushNotification(1, "deadline", PushNotification.Type.DOCUMENT_DEADLINE,
            "title", "body", "2", null));
    }

    private record CapturedRequest(String path, String authorization, JsonNode payload) { }

    private record StubResponse(int status, String body) { }
}
