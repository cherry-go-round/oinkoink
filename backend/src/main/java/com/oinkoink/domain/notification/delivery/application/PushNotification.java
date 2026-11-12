package com.oinkoink.domain.notification.delivery.application;

import org.jspecify.annotations.Nullable;

/** 후속 발송 기능이 제공하는 논리 알림. 같은 회원의 같은 키는 같은 알림이어야 한다. */
public record PushNotification(long memberId, String deduplicationKey, Type type, String title, String body,
    String applicationId, @Nullable String noticeId) {

    public enum Type {
        APPLICATION_DEADLINE, DOCUMENT_DEADLINE, STATUS_CONFIRMATION
    }
}
