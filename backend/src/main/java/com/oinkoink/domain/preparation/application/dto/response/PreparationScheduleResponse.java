package com.oinkoink.domain.preparation.application.dto.response;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonFormat;

public record PreparationScheduleResponse(LocalDate from, LocalDate to, List<Event> events) {
    public record Event(String eventId, LocalDate date,
        @Nullable @JsonFormat(pattern = "HH:mm") LocalTime time, String source, String title,
        @Nullable String noticeId, @Nullable String taskId, @Nullable String point, boolean completed) {
    }
}
