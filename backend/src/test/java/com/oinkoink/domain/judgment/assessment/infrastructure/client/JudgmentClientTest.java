package com.oinkoink.domain.judgment.assessment.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.History;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeContext;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Person;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BatchItem;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.config.JudgmentClientProperties;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * 가짜 판정 API(JDK 내장 HTTP 서버)로 상태 4종·재시도·시간 초과·연결 실패·묶음 나눔을 본다(-249).
 */
class JudgmentClientTest {

    private static final Duration CONNECT_TIMEOUT = Duration.ofMillis(300);
    private static final Duration DETAIL_TIMEOUT = Duration.ofMillis(300);
    private static final Duration BATCH_TIMEOUT = Duration.ofMillis(500);
    private static final Duration SLOWER_THAN_TIMEOUT = Duration.ofSeconds(2);

    private final JsonMapper mapper = JudgmentJsonMapper.create();
    private final List<Received> received = new CopyOnWriteArrayList<>();
    private ExecutorService serverExecutor;
    private HttpServer server;
    private volatile Responder responder;
    private JudgmentClient client;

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
    void judgedDetailReturnsSuccess() throws IOException {
        String body = readJson("judgment/cases/U4-08.json").get("expected").toString();
        responder = (path, request, count) -> new Reply(200, body);

        JudgmentResult<JudgmentDetailResponse> result = client.judgeDetail(detailRequest());

        assertThat(result).isInstanceOfSatisfying(JudgmentResult.Success.class, success -> {
            JudgmentDetailResponse response = (JudgmentDetailResponse)success.response();
            assertThat(response.notice().bestApplyTrackId()).isEqualTo("AT-M08-youth-general");
        });
        assertThat(received).singleElement().satisfies(request -> {
            assertThat(request.path()).isEqualTo(JudgmentClient.DETAIL_PATH);
            assertThat(request.body().get("notice_version_id").asString()).isEqualTo("NV-M08-1");
            assertThat(request.body().get("judge_date").asString()).isEqualTo("2026-10-27");
            assertThat(request.upgrade()).isNull();
        });
    }

    @ParameterizedTest
    @CsvSource({
        "NOT_SUPPORTED, NotSupported",
        "NOT_READY, NotReady",
        "ERROR, JudgmentError",
    })
    void nonJudgedStatusReturnsMatchingResult(String status, String resultType) {
        responder = (path, request, count) -> new Reply(200, "{\"status\":\"" + status + "\"}");

        JudgmentResult<JudgmentDetailResponse> result = client.judgeDetail(detailRequest());

        assertThat(result.getClass().getSimpleName()).isEqualTo(resultType);
        assertThat(received).hasSize(1);
    }

    @Test
    void retriesOnceAfterOverloaded() throws IOException {
        String body = readJson("judgment/api/03-not-supported.expected.json").toString();
        responder = (path, request, count) -> count == 1 ? new Reply(503, "") : new Reply(200, body);

        JudgmentResult<JudgmentDetailResponse> result = client.judgeDetail(detailRequest());

        assertThat(result).isInstanceOf(JudgmentResult.NotSupported.class);
        assertThat(received).hasSize(2);
    }

    @Test
    void overloadedTwiceReturnsOverloaded() {
        responder = (path, request, count) -> new Reply(503, "");

        JudgmentResult<JudgmentDetailResponse> result = client.judgeDetail(detailRequest());

        assertThat(result).isEqualTo(new JudgmentResult.RequestFailure<>(RequestFailureReason.OVERLOADED));
        assertThat(received).hasSize(2);
    }

    @Test
    void gatewayTimeoutIsNotRetried() {
        responder = (path, request, count) -> new Reply(504, "");

        JudgmentResult<JudgmentDetailResponse> result = client.judgeDetail(detailRequest());

        assertThat(result).isEqualTo(new JudgmentResult.RequestFailure<>(RequestFailureReason.TIMEOUT));
        assertThat(received).hasSize(1);
    }

    @Test
    void slowResponseTimesOutWithoutRetry() {
        responder = (path, request, count) -> new Reply(200, "{\"status\":\"NOT_READY\"}", SLOWER_THAN_TIMEOUT);

        long started = System.nanoTime();
        JudgmentResult<JudgmentDetailResponse> result = client.judgeDetail(detailRequest());
        Duration elapsed = Duration.ofNanos(System.nanoTime() - started);

        assertThat(result).isEqualTo(new JudgmentResult.RequestFailure<>(RequestFailureReason.TIMEOUT));
        assertThat(received).hasSize(1);
        assertThat(elapsed).isLessThan(SLOWER_THAN_TIMEOUT);
    }

    @Test
    void refusedConnectionReturnsConnectionFailure() throws IOException {
        int closedPort;
        try (ServerSocket socket = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
            closedPort = socket.getLocalPort();
        }
        JudgmentClient closedClient = createClient("http://127.0.0.1:" + closedPort);

        JudgmentResult<JudgmentDetailResponse> result = closedClient.judgeDetail(detailRequest());

        assertThat(result).isEqualTo(new JudgmentResult.RequestFailure<>(RequestFailureReason.CONNECTION));
    }

    @ParameterizedTest
    @CsvSource({
        "500, '{\"status\":\"ERROR\"}'",
        "200, not-json",
        "200, '{}'",
    })
    void unexpectedResponseReturnsBadResponse(int status, String body) {
        responder = (path, request, count) -> new Reply(status, body);

        JudgmentResult<JudgmentDetailResponse> result = client.judgeDetail(detailRequest());

        assertThat(result).isEqualTo(new JudgmentResult.RequestFailure<>(RequestFailureReason.BAD_RESPONSE));
        assertThat(received).hasSize(1);
    }

    @Test
    void batchUpToLimitIsSentOnce() throws IOException {
        responder = this::replyBatchWithStatuses;
        JsonNode original = readJson("judgment/api/04-list-batch.request.json");
        JudgmentBatchRequest request = mapper.treeToValue(original, JudgmentBatchRequest.class);

        List<JudgmentResult<BatchItem>> results = client.judgeBatch(request);

        assertThat(results).hasSize(request.items().size()).allSatisfy(result ->
            assertThat(result).isInstanceOf(JudgmentResult.NotReady.class));
        assertThat(received).singleElement().satisfies(sent -> {
            assertThat(sent.path()).isEqualTo(JudgmentClient.BATCH_PATH);
            assertThat(sent.body()).isEqualTo(original);
        });
    }

    @Test
    void batchOverLimitIsSplitAndKeepsOrder() {
        // 230건 → 100·100·30. 둘째 덩어리(NV-100부터)만 계속 503
        responder = (path, request, count) -> firstNoticeId(request).equals("NV-100")
            ? new Reply(503, "")
            : replyBatchWithStatuses(path, request, count);
        JudgmentBatchRequest request = batchRequest(230);

        List<JudgmentResult<BatchItem>> results = client.judgeBatch(request);

        assertThat(results).hasSize(230);
        assertThat(results.subList(0, 100)).allSatisfy(result ->
            assertThat(result).isInstanceOf(JudgmentResult.NotReady.class));
        assertThat(results.subList(100, 200)).allSatisfy(result ->
            assertThat(result).isEqualTo(new JudgmentResult.RequestFailure<>(RequestFailureReason.OVERLOADED)));
        assertThat(results.subList(200, 230)).allSatisfy(result ->
            assertThat(result).isInstanceOf(JudgmentResult.NotReady.class));
        // 성공한 덩어리 2번 + 실패한 덩어리 재시도 포함 2번
        assertThat(received).hasSize(4);
        assertThat(received).allSatisfy(sent -> {
            assertThat(sent.body().get("request_id").asString()).isEqualTo("REQ-batch");
            assertThat(sent.body().get("items").size()).isLessThanOrEqualTo(JudgmentClient.BATCH_LIMIT);
        });
    }

    @Test
    void batchJudgedItemReturnsSuccessPerNotice() {
        responder = (path, request, count) -> new Reply(200, """
            {"request_id":"REQ-batch","results":[
              {"notice_version_id":"NV-0","status":"JUDGED",
               "notice":{"result":"ELIGIBLE","eligible_count":1,"total_count":1,"best_apply_track_id":"AT-1"},
               "tracks_summary":[{"apply_track_id":"AT-1","result":"ELIGIBLE"}]},
              {"notice_version_id":"NV-1","status":"ERROR"}]}
            """);

        List<JudgmentResult<BatchItem>> results = client.judgeBatch(batchRequest(2));

        assertThat(results.get(0)).isInstanceOfSatisfying(JudgmentResult.Success.class, success ->
            assertThat(((BatchItem)success.response()).notice().bestApplyTrackId()).isEqualTo("AT-1"));
        assertThat(results.get(1)).isInstanceOf(JudgmentResult.JudgmentError.class);
    }

    @Test
    void batchResponseMissingNoticeReturnsBadResponse() {
        responder = (path, request, count) -> new Reply(200,
            "{\"request_id\":\"REQ-batch\",\"results\":[{\"notice_version_id\":\"NV-0\",\"status\":\"NOT_READY\"}]}");

        List<JudgmentResult<BatchItem>> results = client.judgeBatch(batchRequest(2));

        assertThat(results).containsExactly(
            new JudgmentResult.RequestFailure<>(RequestFailureReason.BAD_RESPONSE),
            new JudgmentResult.RequestFailure<>(RequestFailureReason.BAD_RESPONSE));
    }

    private JudgmentClient createClient(String baseUrl) {
        return new JudgmentClient(new JudgmentClientProperties(baseUrl, CONNECT_TIMEOUT, DETAIL_TIMEOUT,
            BATCH_TIMEOUT));
    }

    private JudgmentDetailRequest detailRequest() {
        try {
            JsonNode original = readJson("judgment/api/01-minsu-detail.request.json");
            return mapper.treeToValue(original, JudgmentDetailRequest.class);
        } catch (IOException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static JudgmentBatchRequest batchRequest(int size) {
        Person person = new Person(1, Map.of(), List.of(), List.of(), List.of(), new History("NONE", null), null);
        List<NoticeContext> items = IntStream.range(0, size)
            .mapToObj(i -> new NoticeContext("NV-" + i, null, null, null, null, null, null))
            .toList();
        return new JudgmentBatchRequest("REQ-batch", LocalDate.of(2026, 10, 29), person, items);
    }

    /** 받은 공고마다 NOT_READY로 답한다 */
    private Reply replyBatchWithStatuses(String path, JsonNode request, int count) {
        ObjectNode response = mapper.createObjectNode();
        response.put("request_id", request.get("request_id").asString());
        ArrayNode results = response.putArray("results");
        request.get("items").forEach(item -> results.addObject()
            .put("notice_version_id", item.get("notice_version_id").asString())
            .put("status", "NOT_READY"));
        return new Reply(200, response.toString());
    }

    private static String firstNoticeId(JsonNode request) {
        return request.get("items").get(0).get("notice_version_id").asString();
    }

    private void handle(HttpExchange exchange) throws IOException {
        try (exchange) {
            JsonNode body = mapper.readTree(exchange.getRequestBody());
            String path = exchange.getRequestURI().getPath();
            received.add(new Received(path, body, exchange.getRequestHeaders().getFirst("Upgrade")));
            Reply reply = responder.reply(path, body, received.size());
            if (!reply.delay().isZero()) {
                Thread.sleep(reply.delay());
            }
            byte[] bytes = reply.body().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(reply.status(), bytes.length == 0 ? -1 : bytes.length);
            if (bytes.length > 0) {
                try (OutputStream output = exchange.getResponseBody()) {
                    output.write(bytes);
                }
            }
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        }
    }

    private JsonNode readJson(String path) throws IOException {
        try (InputStream input = getClass().getClassLoader().getResourceAsStream(path)) {
            assertThat(input).as(path).isNotNull();
            return mapper.readTree(input);
        }
    }

    @FunctionalInterface
    private interface Responder {
        Reply reply(String path, JsonNode request, int count);
    }

    private record Reply(int status, String body, Duration delay) {

        Reply(int status, String body) {
            this(status, body, Duration.ZERO);
        }

    }

    /**
     * @param upgrade Upgrade 헤더. 판정 API(uvicorn)는 h2c 업그레이드 요청을 받지 않아 비어 있어야 한다
     */
    private record Received(String path, JsonNode body, String upgrade) {
    }

}
