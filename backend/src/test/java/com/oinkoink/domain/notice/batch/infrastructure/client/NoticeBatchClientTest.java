package com.oinkoink.domain.notice.batch.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.oinkoink.domain.notice.batch.infrastructure.client.NoticeBatchClient.TriggerResult;
import com.oinkoink.domain.notice.batch.infrastructure.config.NoticeBatchProperties;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 가짜 ai-api(JDK 내장 HTTP 서버)로 요청 모양과 응답별 처리·재시도를 본다.
 */
class NoticeBatchClientTest {

    private static final String SLOT_KEY = "DAILY:2026-11-04";
    private static final int MAX_ATTEMPTS = 3;
    private static final Duration READ_TIMEOUT = Duration.ofMillis(300);

    private final List<String> paths = new CopyOnWriteArrayList<>();
    private final List<String> bodies = new CopyOnWriteArrayList<>();
    private final Queue<Integer> statuses = new ConcurrentLinkedQueue<>();
    private ExecutorService serverExecutor;
    private HttpServer server;
    private volatile Duration responseDelay = Duration.ZERO;
    private NoticeBatchClient client;

    @BeforeEach
    void startServer() throws IOException {
        serverExecutor = Executors.newVirtualThreadPerTaskExecutor();
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", this::handle);
        server.setExecutor(serverExecutor);
        server.start();
        client = createClient("http://127.0.0.1:" + server.getAddress().getPort());
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
        serverExecutor.shutdownNow();
    }

    @Test
    void sendsKindAndSlotKeyToTriggerPath() {
        statuses.add(202);

        client.triggerDailyBatch(SLOT_KEY);

        JsonNode body = JsonMapper.builder().build().readTree(bodies.getFirst());
        assertThat(paths).containsExactly(NoticeBatchClient.PATH);
        assertThat(body.get("kind").asString()).isEqualTo("DAILY");
        assertThat(body.get("slot_key").asString()).isEqualTo(SLOT_KEY);
    }

    @ParameterizedTest
    @CsvSource({
        "202, ACCEPTED",
        "200, ALREADY_REQUESTED",
        "409, BUSY",
        "400, FAILED",
        "422, FAILED",
        "500, FAILED",
    })
    void doesNotRetryAnsweredRequest(int status, TriggerResult expected) {
        statuses.add(status);

        assertThat(client.triggerDailyBatch(SLOT_KEY)).isEqualTo(expected);
        assertThat(paths).hasSize(1);
    }

    @Test
    void retries503UpToLimit() {
        statuses.addAll(List.of(503, 503, 503, 202));

        assertThat(client.triggerDailyBatch(SLOT_KEY)).isEqualTo(TriggerResult.FAILED);
        assertThat(paths).hasSize(MAX_ATTEMPTS);
    }

    @Test
    void succeedsWhenRetryIsAccepted() {
        statuses.addAll(List.of(503, 202));

        assertThat(client.triggerDailyBatch(SLOT_KEY)).isEqualTo(TriggerResult.ACCEPTED);
        assertThat(paths).hasSize(2);
    }

    @Test
    void retriesReadTimeoutWithSameSlotKey() {
        responseDelay = READ_TIMEOUT.multipliedBy(3);
        statuses.addAll(List.of(202, 200, 200));

        assertThat(client.triggerDailyBatch(SLOT_KEY)).isEqualTo(TriggerResult.FAILED);
        assertThat(paths).hasSize(MAX_ATTEMPTS);
        assertThat(bodies).allMatch(body -> body.contains(SLOT_KEY));
    }

    @Test
    void connectionFailureIsFailedWithoutException() throws IOException {
        int closedPort;
        try (ServerSocket socket = new ServerSocket(0, 0, InetAddress.getLoopbackAddress())) {
            closedPort = socket.getLocalPort();
        }

        TriggerResult result = createClient("http://127.0.0.1:" + closedPort).triggerDailyBatch(SLOT_KEY);

        assertThat(result).isEqualTo(TriggerResult.FAILED);
    }

    private NoticeBatchClient createClient(String baseUrl) {
        return new NoticeBatchClient(new NoticeBatchProperties(
            baseUrl, Duration.ofMillis(300), READ_TIMEOUT, MAX_ATTEMPTS, Duration.ofMillis(1)));
    }

    private void handle(HttpExchange exchange) throws IOException {
        try (exchange) {
            paths.add(exchange.getRequestURI().getPath());
            bodies.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            Integer status = statuses.poll();
            sleepResponseDelay();
            exchange.sendResponseHeaders(status == null ? 500 : status, -1);
        }
    }

    private void sleepResponseDelay() {
        try {
            Thread.sleep(responseDelay);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        }
    }

}
