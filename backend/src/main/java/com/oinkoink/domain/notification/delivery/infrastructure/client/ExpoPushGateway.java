package com.oinkoink.domain.notification.delivery.infrastructure.client;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.oinkoink.domain.notification.delivery.application.PushGateway;
import com.oinkoink.domain.notification.delivery.application.PushNotification;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
public class ExpoPushGateway implements PushGateway {
    private static final URI EXPO_PUSH_URI = URI.create("https://exp.host/--/api/v2/push/");

    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final ObjectMapper mapper;
    private final String accessToken;
    private final URI baseUri;

    @Autowired
    public ExpoPushGateway(ObjectMapper mapper, @Value("${oinkoink.push.expo-access-token:}") String accessToken) {
        this(mapper, accessToken, EXPO_PUSH_URI);
    }

    ExpoPushGateway(ObjectMapper mapper, String accessToken, URI baseUri) {
        this.mapper = mapper;
        this.accessToken = accessToken;
        this.baseUri = baseUri;
    }

    @Override
    public List<Result> sendBatch(List<Message> messages) {
        int size = messages.size();
        if (size == 0) {
            return List.of();
        }
        if (size > MAX_BATCH_SIZE) {
            throw new IllegalArgumentException("Expo batch exceeds " + MAX_BATCH_SIZE + " messages");
        }
        List<Map<String, Object>> payload = messages.stream().map(ExpoPushGateway::toPayload).toList();
        try {
            HttpResponse<String> response = post("send", size == 1 ? payload.getFirst() : payload);
            Result error = findHttpFailure(response.statusCode());
            return error == null ? parseTickets(mapper.readTree(response.body()).path("data"), size)
                : Collections.nCopies(size, error);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return Collections.nCopies(size, new Result(Status.RETRY, "INTERRUPTED"));
        } catch (IOException | RuntimeException exception) {
            return Collections.nCopies(size, new Result(Status.RETRY, "NETWORK_OR_RESPONSE_ERROR"));
        }
    }

    private static Map<String, Object> toPayload(Message message) {
        PushNotification notification = message.notification();
        Map<String, @Nullable Object> data = new HashMap<>();
        data.put("version", 1);
        data.put("type", notification.type().name());
        data.put("applicationId", notification.applicationId());
        data.put("noticeId", notification.noticeId());
        return Map.of("to", message.token(), "title", notification.title(), "body", notification.body(), "data", data);
    }

    @Override
    public Result receipt(String ticketId) {
        try {
            HttpResponse<String> response = post("getReceipts", Map.of("ids", List.of(ticketId)));
            Result error = findHttpFailure(response.statusCode());
            if (error != null) {
                return error;
            }
            JsonNode result = mapper.readTree(response.body()).path("data").path(ticketId);
            if (result.isMissingNode() || result.isNull()) {
                return new Result(Status.PENDING, "MISSING_RESULT");
            }
            return "ok".equals(result.path("status").asString()) ? new Result(Status.DELIVERED, "OK")
                : parseExpoError(result);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return new Result(Status.RETRY, "INTERRUPTED");
        } catch (IOException | RuntimeException exception) {
            return new Result(Status.RETRY, "NETWORK_OR_RESPONSE_ERROR");
        }
    }

    private HttpResponse<String> post(String path, Object payload) throws IOException, InterruptedException {
        HttpRequest.Builder builder = HttpRequest.newBuilder(baseUri.resolve(path))
            .timeout(REQUEST_TIMEOUT).header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)));
        if (!accessToken.isBlank()) {
            builder.header("Authorization", "Bearer " + accessToken);
        }
        return client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static @Nullable Result findHttpFailure(int code) {
        if (code == 429 || code >= 500) {
            return new Result(Status.RETRY, "HTTP_" + code);
        }
        return code < 200 || code >= 300 ? new Result(Status.FAILED, "HTTP_" + code) : null;
    }

    private static List<Result> parseTickets(JsonNode data, int size) {
        if (size == 1 && !data.isArray()) {
            return List.of(parseTicket(data));
        }
        if (!data.isArray() || data.size() != size) {
            return Collections.nCopies(size, new Result(Status.RETRY, "TICKET_COUNT_MISMATCH"));
        }
        List<Result> tickets = new ArrayList<>(size);
        data.forEach(ticket -> tickets.add(parseTicket(ticket)));
        return tickets;
    }

    private static Result parseTicket(JsonNode ticket) {
        return switch (ticket.path("status").asString("")) {
            case "ok" -> {
                String id = ticket.path("id").asString("");
                yield id.isBlank() ? new Result(Status.RETRY, "MISSING_TICKET") : new Result(Status.ACCEPTED, id);
            }
            case "error" -> parseExpoError(ticket);
            default -> new Result(Status.RETRY, "MISSING_RESULT");
        };
    }

    private static Result parseExpoError(JsonNode ticket) {
        String error = ticket.path("details").path("error").asString("");
        return switch (error) {
            case "DeviceNotRegistered" -> new Result(Status.INVALID_DEVICE, error);
            case "MessageRateExceeded" -> new Result(Status.RETRY, error);
            default -> new Result(Status.FAILED, "EXPO_ERROR");
        };
    }
}
