package com.oinkoink.domain.notice.domain;

import java.time.LocalDateTime;

import org.jspecify.annotations.Nullable;

public record ReceiptPeriod(@Nullable LocalDateTime startsAt, @Nullable LocalDateTime endsAt,
    String label, boolean continuous) {
}
