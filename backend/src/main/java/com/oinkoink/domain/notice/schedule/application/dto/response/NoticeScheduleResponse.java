package com.oinkoink.domain.notice.schedule.application.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

public record NoticeScheduleResponse(OffsetDateTime asOf, LocalDate from, LocalDate to, List<Event> events) {
    public record Event(String eventId, LocalDate date, @Nullable String time, String event,
        @Nullable String point, String sourceLabel, String noticeId, String noticeTitle, boolean isMyApplication) {
    }
}
