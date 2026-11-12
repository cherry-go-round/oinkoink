package com.oinkoink.domain.notification.delivery.application;

/** Expo 호출을 격리한다. 오류 코드는 토큰이나 응답 본문을 포함하지 않는다. */
public interface PushGateway {
    Result send(String token, PushNotification notification);

    Result receipt(String ticketId);

    enum Status { ACCEPTED, DELIVERED, RETRY, INVALID_DEVICE, FAILED, PENDING }

    record Result(Status status, String detail) { }
}
