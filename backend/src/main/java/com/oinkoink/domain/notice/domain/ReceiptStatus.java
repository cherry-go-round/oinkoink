package com.oinkoink.domain.notice.domain;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

import org.jspecify.annotations.Nullable;

/** 모집 상태는 원문에서 확인한 접수 기간만으로 계산한다. 종료 시각부터는 마감이다. */
public record ReceiptStatus(RecruitmentStatus status, @Nullable LocalDateTime startsAt,
    @Nullable LocalDateTime endsAt, String label) {

    public static ReceiptStatus calculate(List<ReceiptPeriod> periods, LocalDateTime now) {
        LocalDateTime start = periods.stream().map(ReceiptPeriod::startsAt).filter(Objects::nonNull)
            .min(Comparator.naturalOrder()).orElse(null);
        LocalDateTime end = periods.stream().map(ReceiptPeriod::endsAt).filter(Objects::nonNull)
            .max(Comparator.naturalOrder()).orElse(null);
        if (start != null && now.isBefore(start)) {
            return new ReceiptStatus(RecruitmentStatus.BEFORE_RECEIPT, start, end, "접수 예정");
        }
        if (end != null && !now.isBefore(end)) {
            return new ReceiptStatus(RecruitmentStatus.CLOSED, start, end, "마감");
        }
        if (periods.stream().anyMatch(ReceiptPeriod::continuous)) {
            return new ReceiptStatus(RecruitmentStatus.RECEIVING, start, end, "접수 중(수시)");
        }
        if (start == null || end == null) {
            return new ReceiptStatus(RecruitmentStatus.UNKNOWN, start, end, "일정 미확인");
        }
        String activeLabel = periods.stream()
            .filter(period -> isActive(period, now)).map(ReceiptPeriod::label)
            .filter(label -> !label.isBlank()).distinct().reduce((a, b) -> a + " · " + b).orElse("");
        return new ReceiptStatus(RecruitmentStatus.RECEIVING, start, end,
            activeLabel.isBlank() ? "접수 중" : activeLabel + " 접수 중");
    }

    private static boolean isActive(ReceiptPeriod period, LocalDateTime now) {
        LocalDateTime start = period.startsAt();
        LocalDateTime end = period.endsAt();
        return start != null && end != null && !now.isBefore(start) && now.isBefore(end);
    }
}
