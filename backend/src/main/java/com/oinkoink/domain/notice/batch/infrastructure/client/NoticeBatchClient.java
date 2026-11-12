package com.oinkoink.domain.notice.batch.infrastructure.client;

import java.net.http.HttpClient;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.oinkoink.domain.notice.batch.infrastructure.config.NoticeBatchProperties;

/**
 * ai-api 배치 트리거({@code POST /internal/batches})를 부르는 클라이언트.
 *
 * <p>같은 {@code slot_key}는 새 배치를 만들지 않으므로, 응답 시간 초과 뒤에 다시 보내도 중복 실행되지 않는다.
 * 503과 연결 실패·응답 시간 초과만 다시 보낸다.
 */
public class NoticeBatchClient {

    static final String PATH = "/internal/batches";
    private static final String DAILY_KIND = "DAILY";

    private static final Logger log = LoggerFactory.getLogger(NoticeBatchClient.class);

    private final RestClient client;
    private final NoticeBatchProperties properties;

    public NoticeBatchClient(NoticeBatchProperties properties) {
        // 판정 클라이언트와 같은 이유로 평문 연결에서 HTTP/1.1을 쓴다
        HttpClient httpClient = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(properties.connectTimeout())
            .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(properties.readTimeout());
        this.client = RestClient.builder()
            .baseUrl(properties.baseUrl())
            .requestFactory(requestFactory)
            .build();
        this.properties = properties;
    }

    /**
     * 정기 배치를 요청한다. 실패해도 예외를 던지지 않고 {@link TriggerResult#FAILED}를 돌려준다.
     */
    public TriggerResult triggerDailyBatch(String slotKey) {
        BatchTriggerRequest request = new BatchTriggerRequest(DAILY_KIND, slotKey);
        for (int attempt = 1; attempt <= properties.maxAttempts(); attempt++) {
            Attempt result = postOnce(request);
            if (!result.retryable()) {
                return result.result();
            }
            log.warn("배치 트리거 {}번째 호출 실패, slot_key={}", attempt, slotKey);
            if (attempt < properties.maxAttempts() && !waitBeforeRetry()) {
                return TriggerResult.FAILED;
            }
        }
        return TriggerResult.FAILED;
    }

    private Attempt postOnce(BatchTriggerRequest request) {
        try {
            int status = client.post()
                .uri(PATH)
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .exchange((httpRequest, response) -> response.getStatusCode().value());
            return classify(status);
        } catch (ResourceAccessException exception) {
            return new Attempt(TriggerResult.FAILED, true);
        } catch (RestClientException exception) {
            log.error("배치 트리거 요청 오류 ({})", exception.getClass().getSimpleName());
            return new Attempt(TriggerResult.FAILED, false);
        }
    }

    private static Attempt classify(int status) {
        return switch (status) {
            case 202 -> new Attempt(TriggerResult.ACCEPTED, false);
            case 200 -> new Attempt(TriggerResult.ALREADY_REQUESTED, false);
            case 409 -> new Attempt(TriggerResult.BUSY, false);
            case 503 -> new Attempt(TriggerResult.FAILED, true);
            default -> {
                log.error("배치 트리거 예상하지 못한 응답: {}", status);
                yield new Attempt(TriggerResult.FAILED, false);
            }
        };
    }

    private boolean waitBeforeRetry() {
        try {
            Thread.sleep(properties.retryDelay());
            return true;
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /** 트리거 호출 결과. */
    public enum TriggerResult {
        /** 새 배치가 접수되었다(202). */
        ACCEPTED,
        /** 같은 slot_key의 배치가 이미 있다(200). */
        ALREADY_REQUESTED,
        /** 다른 배치가 대기·실행 중이라 받지 않았다(409). */
        BUSY,
        /** 재시도까지 실패했거나 예상하지 못한 응답이다. */
        FAILED
    }

    private record Attempt(TriggerResult result, boolean retryable) {
    }

    private record BatchTriggerRequest(String kind, @JsonProperty("slot_key") String slotKey) {
    }

}
