package com.oinkoink.domain.notification.application.dto.response;

public record NotificationPreferencesResponse(boolean selectionCompleted, boolean applicationSchedule,
    boolean documentDeadline, boolean noticeChange) {
    public static NotificationPreferencesResponse unselected() {
        return new NotificationPreferencesResponse(false, false, false, false);
    }
}
