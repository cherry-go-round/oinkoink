package com.oinkoink.domain.preparation.application.dto.response;

import java.time.LocalDate;
import java.time.LocalTime;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonFormat;

/** 달력과 다음 할 일에서도 사용하는 CUSTOM 조회 결과. */
public record CustomTask(String taskId, String source, String title, @Nullable LocalDate dueDate,
    @Nullable @JsonFormat(pattern = "HH:mm") LocalTime dueTime,
    @Nullable String memo, @Nullable String applicationId, boolean completed) {
}
