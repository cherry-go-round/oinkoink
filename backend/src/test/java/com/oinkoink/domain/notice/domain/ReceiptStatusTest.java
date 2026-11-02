package com.oinkoink.domain.notice.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

class ReceiptStatusTest {

    @Test
    void rankIntervalsUseWholeWindowAndShowActiveRank() {
        List<ReceiptPeriod> periods = List.of(
            new ReceiptPeriod(time("2026-11-02T09:00"), time("2026-11-02T17:00"), "1순위", false),
            new ReceiptPeriod(time("2026-11-04T09:00"), time("2026-11-04T17:00"), "2순위", false));
        assertThat(ReceiptStatus.calculate(periods, time("2026-11-02T08:59")).status())
            .isEqualTo(RecruitmentStatus.BEFORE_RECEIPT);
        assertThat(ReceiptStatus.calculate(periods, time("2026-11-02T10:00")).label()).isEqualTo("1순위 접수 중");
        assertThat(ReceiptStatus.calculate(periods, time("2026-11-03T10:00")).status())
            .isEqualTo(RecruitmentStatus.RECEIVING);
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

    private static LocalDateTime time(String value) {
        return LocalDateTime.parse(value);
    }
}
