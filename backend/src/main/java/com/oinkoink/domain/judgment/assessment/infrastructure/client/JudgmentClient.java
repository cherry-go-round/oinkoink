package com.oinkoink.domain.judgment.assessment.infrastructure.client;

import java.net.ConnectException;
import java.net.http.HttpClient;
import java.net.http.HttpConnectTimeoutException;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.converter.json.JacksonJsonHttpMessageConverter;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeContext;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BatchItem;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentBatchResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.NoticeStatus;
import com.oinkoink.domain.judgment.assessment.infrastructure.config.JudgmentClientProperties;

/**
 * Python 판정 API(결정 82, 계약 183)를 부르는 클라이언트. 실패 처리는 -249를 따른다.
 *
 * <ul>
 *     <li>연결 실패(거부·연결 시간 초과)와 503만 즉시 1번 재시도한다</li>
 *     <li>응답 시간 초과·504·ERROR는 재시도하지 않는다. 판정 API도 같은 시간에 계산을 끊는다</li>
 *     <li>묶음은 100건씩 나눠 동시에 보내고, 공고마다 결과를 입력 순서대로 돌려준다.
 *     덩어리 하나가 실패하면 그 덩어리의 공고만 {@link JudgmentResult.RequestFailure}다</li>
 * </ul>
 */
public class JudgmentClient {

    static final String DETAIL_PATH = "/internal/judgments";
    static final String BATCH_PATH = "/internal/judgments/batch";
    static final int BATCH_LIMIT = 100;

    private final RestClient detailClient;
    private final RestClient batchClient;

    public JudgmentClient(JudgmentClientProperties properties) {
        // JDK 기본값(HTTP/2)은 평문 연결에서 h2c 업그레이드를 시도하는데, 판정 API(uvicorn)는 업그레이드 요청을 받지 않는다
        HttpClient httpClient = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(properties.connectTimeout())
            .build();
        JacksonJsonHttpMessageConverter converter = new JacksonJsonHttpMessageConverter(JudgmentJsonMapper.create());
        this.detailClient = createRestClient(properties.baseUrl(), httpClient, properties.detailTimeout(), converter);
        this.batchClient = createRestClient(properties.baseUrl(), httpClient, properties.batchTimeout(), converter);
    }

    public JudgmentResult<JudgmentDetailResponse> judgeDetail(JudgmentDetailRequest request) {
        Exchange<JudgmentDetailResponse> exchange = post(detailClient, DETAIL_PATH, request,
            JudgmentDetailResponse.class);
        if (exchange.failure() != null) {
            return new JudgmentResult.RequestFailure<>(exchange.failure());
        }
        if (exchange.body().status() == null) {
            return new JudgmentResult.RequestFailure<>(RequestFailureReason.BAD_RESPONSE);
        }
        return toResult(exchange.body().status(), exchange.body());
    }

    /**
     * 공고마다 결과를 요청의 items 순서대로 돌려준다. 100건을 넘으면 나눠서 동시에 보낸다.
     */
    public List<JudgmentResult<BatchItem>> judgeBatch(JudgmentBatchRequest request) {
        List<List<NoticeContext>> chunks = partition(request.items());
        if (chunks.size() == 1) {
            return judgeChunk(request, chunks.getFirst());
        }
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<CompletableFuture<List<JudgmentResult<BatchItem>>>> futures = chunks.stream()
                .map(chunk -> CompletableFuture.supplyAsync(() -> judgeChunk(request, chunk), executor))
                .toList();
            List<JudgmentResult<BatchItem>> results = new ArrayList<>(request.items().size());
            futures.forEach(future -> results.addAll(future.join()));
            return results;
        }
    }

    private List<JudgmentResult<BatchItem>> judgeChunk(JudgmentBatchRequest request, List<NoticeContext> chunk) {
        JudgmentBatchRequest chunkRequest = new JudgmentBatchRequest(
            request.requestId(), request.judgeDate(), request.person(), chunk);
        Exchange<JudgmentBatchResponse> exchange = post(batchClient, BATCH_PATH, chunkRequest,
            JudgmentBatchResponse.class);
        RequestFailureReason failure = exchange.failure();
        if (failure == null && !matchesItems(exchange.body(), chunk)) {
            failure = RequestFailureReason.BAD_RESPONSE;
        }
        if (failure != null) {
            JudgmentResult<BatchItem> failed = new JudgmentResult.RequestFailure<>(failure);
            return chunk.stream().map(item -> failed).toList();
        }
        return exchange.body().results().stream()
            .map(item -> toResult(item.status(), item))
            .toList();
    }

    /** 응답이 보낸 공고를 같은 순서로 하나씩 담았는지 */
    private static boolean matchesItems(JudgmentBatchResponse response, List<NoticeContext> chunk) {
        List<BatchItem> results = response.results();
        if (results == null || results.size() != chunk.size()) {
            return false;
        }
        for (int i = 0; i < chunk.size(); i++) {
            BatchItem item = results.get(i);
            if (item.status() == null || !chunk.get(i).noticeVersionId().equals(item.noticeVersionId())) {
                return false;
            }
        }
        return true;
    }

    private static <T> JudgmentResult<T> toResult(NoticeStatus status, T response) {
        return switch (status) {
            case JUDGED -> new JudgmentResult.Success<>(response);
            case NOT_SUPPORTED -> new JudgmentResult.NotSupported<>();
            case NOT_READY -> new JudgmentResult.NotReady<>();
            case ERROR -> new JudgmentResult.JudgmentError<>();
        };
    }

    private static <T> Exchange<T> post(RestClient client, String path, Object body, Class<T> type) {
        Exchange<T> first = postOnce(client, path, body, type);
        if (first.retryable()) {
            return postOnce(client, path, body, type);
        }
        return first;
    }

    private static <T> Exchange<T> postOnce(RestClient client, String path, Object body, Class<T> type) {
        try {
            return client.post()
                .uri(path)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((request, response) -> {
                    HttpStatusCode status = response.getStatusCode();
                    if (status.isSameCodeAs(HttpStatus.SERVICE_UNAVAILABLE)) {
                        return Exchange.failure(RequestFailureReason.OVERLOADED, true);
                    }
                    if (status.isSameCodeAs(HttpStatus.GATEWAY_TIMEOUT)) {
                        return Exchange.failure(RequestFailureReason.TIMEOUT, false);
                    }
                    if (!status.is2xxSuccessful()) {
                        return Exchange.failure(RequestFailureReason.BAD_RESPONSE, false);
                    }
                    T parsed = response.bodyTo(type);
                    if (parsed == null) {
                        return Exchange.failure(RequestFailureReason.BAD_RESPONSE, false);
                    }
                    return Exchange.success(parsed);
                });
        } catch (ResourceAccessException exception) {
            return classifyIoFailure(exception);
        } catch (RestClientException exception) {
            return Exchange.failure(RequestFailureReason.BAD_RESPONSE, false);
        }
    }

    /** 입출력 예외를 연결 실패(재시도함)·시간 초과·그 밖의 연결 끊김으로 나눈다 */
    private static <T> Exchange<T> classifyIoFailure(ResourceAccessException exception) {
        boolean timedOut = false;
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof ConnectException || cause instanceof HttpConnectTimeoutException) {
                return Exchange.failure(RequestFailureReason.CONNECTION, true);
            }
            if (cause instanceof HttpTimeoutException) {
                timedOut = true;
            }
        }
        if (timedOut) {
            return Exchange.failure(RequestFailureReason.TIMEOUT, false);
        }
        return Exchange.failure(RequestFailureReason.CONNECTION, false);
    }

    private static List<List<NoticeContext>> partition(List<NoticeContext> items) {
        List<List<NoticeContext>> chunks = new ArrayList<>();
        for (int start = 0; start < items.size(); start += BATCH_LIMIT) {
            chunks.add(items.subList(start, Math.min(start + BATCH_LIMIT, items.size())));
        }
        return chunks;
    }

    private static RestClient createRestClient(String baseUrl, HttpClient httpClient, Duration readTimeout,
        JacksonJsonHttpMessageConverter converter) {
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(readTimeout);
        return RestClient.builder()
            .baseUrl(baseUrl)
            .requestFactory(requestFactory)
            .configureMessageConverters(converters -> converters.registerDefaults().withJsonConverter(converter))
            .build();
    }

    /** 한 번 보낸 결과. 응답 본문 또는 실패 까닭 중 하나를 담는다 */
    private record Exchange<T>(T body, RequestFailureReason failure, boolean retryable) {

        static <T> Exchange<T> success(T body) {
            return new Exchange<>(body, null, false);
        }

        static <T> Exchange<T> failure(RequestFailureReason reason, boolean retryable) {
            return new Exchange<>(null, reason, retryable);
        }

    }

}
