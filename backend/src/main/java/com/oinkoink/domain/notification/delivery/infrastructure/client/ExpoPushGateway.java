package com.oinkoink.domain.notification.delivery.infrastructure.client;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.oinkoink.domain.notification.delivery.application.PushGateway;
import com.oinkoink.domain.notification.delivery.application.PushNotification;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
public class ExpoPushGateway implements PushGateway {
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final ObjectMapper mapper;
    private final String accessToken;

    public ExpoPushGateway(ObjectMapper mapper, @Value("${oinkoink.push.expo-access-token:}") String accessToken) {
        this.mapper = mapper;
        this.accessToken = accessToken;
    }

    @Override
    public Result send(String token, PushNotification notification) {
        Map<String, @Nullable Object> data = new HashMap<>();
        data.put("version", 1);
        data.put("type", notification.type().name());
        data.put("applicationId", notification.applicationId());
        data.put("noticeId", notification.noticeId());
        Map<String, Object> message = Map.of("to", token, "title", notification.title(), "body", notification.body(),
            "data", data);
        return post("send", message, null);
    }

    @Override
    public Result receipt(String ticketId) {
        return post("getReceipts", Map.of("ids", List.of(ticketId)), ticketId);
    }

    private Result post(String path, Object payload, @Nullable String receiptId) {
        try {
            HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create("https://exp.host/--/api/v2/push/" + path))
                .timeout(Duration.ofSeconds(15)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)));
            if (!accessToken.isBlank()) {
                builder.header("Authorization", "Bearer " + accessToken);
            }
            HttpResponse<String> response = client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            int code = response.statusCode();
            if (code == 429 || code >= 500) {
                return new Result(Status.RETRY, "HTTP_" + code);
            }
            if (code < 200 || code >= 300) {
                return new Result(Status.FAILED, "HTTP_" + code);
            }
            JsonNode root = mapper.readTree(response.body());
            JsonNode data = root.path("data");
            JsonNode result = receiptId == null ? (data.isArray() ? data.path(0) : data) : data.path(receiptId);
            if (result.isMissingNode() || result.isNull()) {
                return new Result(receiptId == null ? Status.RETRY : Status.PENDING, "MISSING_RESULT");
            }
            if ("ok".equals(result.path("status").asString())) {
                if (receiptId != null) {
                    return new Result(Status.DELIVERED, "OK");
                }
                String id = result.path("id").asString("");
                return id.isBlank() ? new Result(Status.RETRY, "MISSING_TICKET") : new Result(Status.ACCEPTED, id);
            }
            String error = result.path("details").path("error").asString("");
            return switch (error) {
                case "DeviceNotRegistered" -> new Result(Status.INVALID_DEVICE, error);
                case "MessageRateExceeded" -> new Result(Status.RETRY, error);
                default -> new Result(Status.FAILED, "EXPO_ERROR");
            };
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return new Result(Status.RETRY, "INTERRUPTED");
        } catch (Exception exception) {
            return new Result(Status.RETRY, "NETWORK_OR_RESPONSE_ERROR");
        }
    }
}
