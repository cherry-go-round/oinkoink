package com.oinkoink.domain.housingapplication.wishlist.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;

/** 저장한 주택 카드의 접수 일정(-535 D6): 공통 접수 먼저, 없으면 신청 구분별 접수 중 가장 이른 것. */
class SavedHouseScheduleRuleTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 9, 1);

    @Test
    void commonApplyScheduleComesFirstAndShowsItsEnd() {
        var schedule = List.of(
            apply("AT-youth", "2026-09-03", "2026-09-04"),
            new ScheduleEntry("NOTICE", null, "FIXED", LocalDate.of(2026, 8, 28), null, null, null, "모집공고"),
            new ScheduleEntry("APPLY", null, "FIXED", LocalDate.of(2026, 9, 9), LocalTime.of(10, 0),
                LocalDate.of(2026, 9, 11), LocalTime.of(17, 0), "인터넷 청약"));

        var next = SavedHouseScheduleRule.find(schedule, TODAY).orElseThrow();

        assertThat(next.sourceLabel()).isEqualTo("인터넷 청약");
        assertThat(next.point()).isEqualTo("END");
        assertThat(next.date()).isEqualTo(LocalDate.of(2026, 9, 11));
    }

    @Test
    void withoutCommonApplyTheEarliestTrackApplyIsShown() {
        var schedule = List.of(
            apply("AT-newlywed", "2026-09-07", "2026-09-08"),
            apply("AT-youth", "2026-09-03", "2026-09-04"),
            apply("AT-elderly", "2026-08-20", "2026-08-21"));

        var next = SavedHouseScheduleRule.find(schedule, TODAY).orElseThrow();

        assertThat(next.sourceLabel()).isEqualTo("AT-youth 접수");
        assertThat(next.date()).isEqualTo(LocalDate.of(2026, 9, 4));
    }

    @Test
    void passedApplyLeavesNothingAndUndatedApplyIsStillShown() {
        assertThat(SavedHouseScheduleRule.find(List.of(apply(null, "2026-08-20", "2026-08-21")), TODAY)).isEmpty();
        assertThat(SavedHouseScheduleRule.find(List.of(), TODAY)).isEmpty();

        var undated = SavedHouseScheduleRule.find(
            List.of(new ScheduleEntry("APPLY", null, "TBD", null, null, null, null, "접수 추후 안내")), TODAY)
            .orElseThrow();
        assertThat(undated.dateStatus()).isEqualTo("TBD");
        assertThat(undated.date()).isNull();
    }

    private static ScheduleEntry apply(@Nullable String trackId, String start, String end) {
        return new ScheduleEntry("APPLY", trackId, "FIXED", LocalDate.parse(start), null, LocalDate.parse(end), null,
            (trackId == null ? "공통" : trackId) + " 접수");
    }
}
