package com.oinkoink.domain.notification.settings.presentation.dto;

import jakarta.validation.constraints.NotNull;

public record NotificationPreferencesRequest(@NotNull Boolean applicationSchedule,
    @NotNull Boolean documentDeadline, @NotNull Boolean noticeChange) {
}
