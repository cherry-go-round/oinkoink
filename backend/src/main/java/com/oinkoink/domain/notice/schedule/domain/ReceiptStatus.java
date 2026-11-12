package com.oinkoink.domain.notice.schedule.domain;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.search.domain.RecruitmentStatus;

/** 모집 상태는 원문에서 확인한 접수 기간만으로 계산한다. 종료 시각부터는 마감이다. */
public record ReceiptStatus(RecruitmentStatus status, @Nullable LocalDateTime startsAt,
    @Nullable LocalDateTime endsAt, String label) {

    public static ReceiptStatus calculate(List<ReceiptPeriod> periods, LocalDateTime now) {
        ReceiptWindow window = ReceiptWindow.from(periods);
        RecruitmentStatus status = window.statusAt(now);
        String label = switch (status) {
            case BEFORE_RECEIPT -> "접수 예정";
            case CLOSED -> "마감";
            case UNKNOWN -> "일정 미확인";
            case RECEIVING -> window.continuous() ? "접수 중(수시)" : createActiveLabel(periods, now);
        };
        return new ReceiptStatus(status, window.start(), window.end(), label);
    }

    /** 순위별 기간 사이의 공백을 포함한 전체 접수 창과 수시접수 여부. */
    private record ReceiptWindow(@Nullable LocalDateTime start, @Nullable LocalDateTime end, boolean continuous) {

        private static ReceiptWindow from(List<ReceiptPeriod> periods) {
            LocalDateTime start = periods.stream().map(ReceiptPeriod::startsAt).filter(Objects::nonNull)
                .min(Comparator.naturalOrder()).orElse(null);
            LocalDateTime end = periods.stream().map(ReceiptPeriod::endsAt).filter(Objects::nonNull)
                .max(Comparator.naturalOrder()).orElse(null);
            return new ReceiptWindow(start, end, periods.stream().anyMatch(ReceiptPeriod::continuous));
        }

        /** 확정 시작·마감을 수시 여부보다 먼저 적용한다. */
        private RecruitmentStatus statusAt(LocalDateTime now) {
            if (start != null && now.isBefore(start)) {
                return RecruitmentStatus.BEFORE_RECEIPT;
            }
            if (end != null && !now.isBefore(end)) {
                return RecruitmentStatus.CLOSED;
            }
            if (continuous) {
                return RecruitmentStatus.RECEIVING;
            }
            return start == null || end == null ? RecruitmentStatus.UNKNOWN : RecruitmentStatus.RECEIVING;
        }
    }

    private static String createActiveLabel(List<ReceiptPeriod> periods, LocalDateTime now) {
        String active = periods.stream().filter(period -> isActive(period, now)).map(ReceiptPeriod::label)
            .filter(label -> !label.isBlank()).distinct().collect(Collectors.joining(" · "));
        return active.isBlank() ? "접수 중" : active + " 접수 중";
    }

    private static boolean isActive(ReceiptPeriod period, LocalDateTime now) {
        LocalDateTime start = period.startsAt();
        LocalDateTime end = period.endsAt();
        return start != null && end != null && !now.isBefore(start) && now.isBefore(end);
    }
}
