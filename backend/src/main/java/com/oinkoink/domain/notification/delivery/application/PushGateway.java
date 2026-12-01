package com.oinkoink.domain.notification.delivery.application;

import java.time.Duration;
import java.util.List;

/** Expo 호출을 격리한다. 오류 코드는 토큰이나 응답 본문을 포함하지 않는다. */
public interface PushGateway {
    int MAX_BATCH_SIZE = 100;
    Duration REQUEST_TIMEOUT = Duration.ofSeconds(15);

    /** 최대 100건을 전송하고, 입력 순서에 맞춰 메시지마다 결과를 하나씩 돌려준다. */
    List<Result> sendBatch(List<Message> messages);

    Result receipt(String ticketId);

    enum Status { ACCEPTED, DELIVERED, RETRY, INVALID_DEVICE, FAILED, PENDING }

    record Message(String token, PushNotification notification) { }

    record Result(Status status, String detail) { }
}
