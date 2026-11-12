package com.oinkoink.domain.notice.schedule.domain;

import java.time.LocalDateTime;

import org.jspecify.annotations.Nullable;

/** 계산용 경계와 원문 일정을 함께 보존한다. 원문에 없는 시각은 응답으로 만들지 않는다. */
public record ReceiptPeriod(
    @Nullable LocalDateTime startsAt,
    @Nullable LocalDateTime endsAt,
    String label,
    boolean continuous,
    Source source) {

    public ReceiptPeriod(@Nullable LocalDateTime startsAt, @Nullable LocalDateTime endsAt,
        String label, boolean continuous) {
        this(startsAt, endsAt, label, continuous, new Source("", label,
            startsAt == null && endsAt == null ? null : "FIXED", true, true));
    }

    /** 접수 일정 원문. 날짜만 있으면 hasStartTime·hasEndTime이 false다. */
    public record Source(
        String applyTrackId,
        String sourceLabel,
        @Nullable String dateStatus,
        boolean hasStartTime,
        boolean hasEndTime) {
    }
}
