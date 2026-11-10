package com.oinkoink.domain.notification.presentation.dto;

import jakarta.validation.constraints.NotNull;

public record NotificationPreferencesRequest(@NotNull Boolean applicationSchedule,
    @NotNull Boolean documentDeadline, @NotNull Boolean noticeChange) {
}
