package com.oinkoink.domain.notice.schedule.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.search.domain.RecruitmentStatus;

class ReceiptStatusTest {

    @Test
    void rankIntervalsUseWholeWindowAndShowActiveRank() {
        List<ReceiptPeriod> periods = List.of(
            new ReceiptPeriod(time("2026-11-02T09:00"), time("2026-11-02T17:00"), "1순위", false),
            new ReceiptPeriod(time("2026-11-04T09:00"), time("2026-11-04T17:00"), "2순위", false));
        assertThat(ReceiptStatus.calculate(periods, time("2026-11-02T08:59")).status())
            .isEqualTo(RecruitmentStatus.BEFORE_RECEIPT);
        assertThat(ReceiptStatus.calculate(periods, time("2026-11-02T10:00")).label()).isEqualTo("1순위 접수 중");
        ReceiptStatus gap = ReceiptStatus.calculate(periods, time("2026-11-03T10:00"));
        assertThat(gap.status()).isEqualTo(RecruitmentStatus.RECEIVING);
        assertThat(gap.label()).isEqualTo("접수 중");
        assertThat(ReceiptStatus.calculate(periods, time("2026-11-04T17:00")).status())
            .isEqualTo(RecruitmentStatus.CLOSED);
        assertThat(ReceiptStatus.calculate(periods, time("2026-11-04T17:01")).status())
            .isEqualTo(RecruitmentStatus.CLOSED);
    }

    @Test
    void missingPeriodIsUnknownAndNotInvented() {
        ReceiptStatus result = ReceiptStatus.calculate(List.of(), time("2026-11-02T10:00"));
        assertThat(result.status()).isEqualTo(RecruitmentStatus.UNKNOWN);
        assertThat(result.startsAt()).isNull();
        assertThat(result.endsAt()).isNull();
    }

    @Test
    void continuousApplicationClosesAtConfirmedDeadline() {
        List<ReceiptPeriod> periods = List.of(new ReceiptPeriod(time("2026-01-01T09:00"),
            time("2026-12-31T18:00"), "", true));
        assertThat(ReceiptStatus.calculate(periods, time("2026-11-02T10:00")).label()).isEqualTo("접수 중(수시)");
        assertThat(ReceiptStatus.calculate(periods, time("2027-01-01T00:00")).status())
            .isEqualTo(RecruitmentStatus.CLOSED);
    }

    @Test
    void partialDatesPreserveKnownBoundaryAndContinuousPriority() {
        LocalDateTime start = time("2026-11-02T09:00");
        LocalDateTime end = time("2026-11-04T17:00");
        List<ReceiptPeriod> startOnly = List.of(new ReceiptPeriod(start, null, "", false));
        assertThat(ReceiptStatus.calculate(startOnly, start.minusMinutes(1)).status())
            .isEqualTo(RecruitmentStatus.BEFORE_RECEIPT);
        assertThat(ReceiptStatus.calculate(startOnly, start).status()).isEqualTo(RecruitmentStatus.UNKNOWN);
        assertThat(ReceiptStatus.calculate(List.of(new ReceiptPeriod(null, end, "", false)), end).status())
            .isEqualTo(RecruitmentStatus.CLOSED);
        assertThat(ReceiptStatus.calculate(List.of(new ReceiptPeriod(null, null, "", true)), start).label())
            .isEqualTo("접수 중(수시)");
    }

    @Test
    void activeLabelsKeepOrderDeduplicateAndExcludeEndingPeriod() {
        LocalDateTime start = time("2026-11-02T09:00");
        LocalDateTime end = time("2026-11-04T17:00");
        List<ReceiptPeriod> periods = List.of(
            new ReceiptPeriod(start, end, "1순위", false),
            new ReceiptPeriod(start, end, "1순위", false),
            new ReceiptPeriod(start, end, " ", false),
            new ReceiptPeriod(start, end, "2순위", false),
            new ReceiptPeriod(start.minusDays(1), start, "종료", false));
        assertThat(ReceiptStatus.calculate(periods, start).label()).isEqualTo("1순위 · 2순위 접수 중");
    }

    private static LocalDateTime time(String value) {
        return LocalDateTime.parse(value);
    }
}
