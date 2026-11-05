package com.oinkoink.domain.preparation.domain;

import java.time.LocalDate;
import java.time.LocalTime;

import org.jspecify.annotations.Nullable;

/** 직접 입력값. 날짜만 있는 기한에 시각을 보충하지 않는다. */
public record CustomTaskInput(String title, @Nullable LocalDate dueDate, @Nullable LocalTime dueTime,
    @Nullable String memo, @Nullable Long applicationId) {
    public CustomTaskInput {
        title = title.strip();
        if (title.isEmpty() || title.length() > 200 || (memo != null && memo.length() > 2000)
            || (dueTime != null && (dueDate == null || dueTime.getSecond() != 0 || dueTime.getNano() != 0))) {
            throw new IllegalArgumentException("할 일 제목·메모·기한을 확인해 주세요.");
        }
        memo = memo == null || memo.isBlank() ? null : memo;
    }
}
