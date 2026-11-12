package com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;

class NextScheduleRuleTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 4);

    @Test
    void skipsPassedCandidateAndKeepsTodayAsUpcoming() {
        var schedule = List.of(
            day("DOC_SUBMIT", null, "2026-11-03"),
            day("WINNER_ANNOUNCE", null, "2026-11-04"));
        var next = NextScheduleRule.find(ApplicationStatus.DOCUMENT_TARGET, null, schedule, TODAY).orElseThrow();
        assertThat(next.event()).isEqualTo("WINNER_ANNOUNCE");
        assertThat(next.date()).isEqualTo(TODAY);
        assertThat(next.point()).isNull();
    }

    @Test
    void periodShowsEndDateAndIsUpcomingUntilItEnds() {
        var schedule = List.of(new ScheduleEntry("DOC_SUBMIT", null, "FIXED", LocalDate.of(2026, 11, 1),
            LocalTime.of(10, 0), LocalDate.of(2026, 11, 5), LocalTime.of(16, 0), "서류 제출"));
        var next = NextScheduleRule.find(ApplicationStatus.DOCUMENT_TARGET, null, schedule, TODAY).orElseThrow();
        assertThat(next.point()).isEqualTo("END");
        assertThat(next.date()).isEqualTo(LocalDate.of(2026, 11, 5));
        assertThat(next.time()).isEqualTo(LocalTime.of(16, 0));
    }

    @Test
    void undatedScheduleIsUpcomingWithoutDate() {
        var schedule = List.of(new ScheduleEntry("CONTRACT", null, "TBD", null, null, null, null, "계약 추후 안내"));
        var next = NextScheduleRule.find(ApplicationStatus.SELECTED, null, schedule, TODAY).orElseThrow();
        assertThat(next.dateStatus()).isEqualTo("TBD");
        assertThat(next.date()).isNull();
    }

    @Test
    void usesRecordedTrackAndCommonScheduleOnly() {
        var schedule = List.of(
            day("WINNER_ANNOUNCE", "other", "2026-11-10"),
            day("WINNER_ANNOUNCE", "mine", "2026-11-20"),
            day("WINNER_ANNOUNCE", null, "2026-11-30"));
        assertThat(NextScheduleRule.find(ApplicationStatus.SUBMITTED, "mine", schedule, TODAY).orElseThrow().date())
            .isEqualTo(LocalDate.of(2026, 11, 20));
        assertThat(NextScheduleRule.find(ApplicationStatus.SUBMITTED, null, schedule, TODAY).orElseThrow().date())
            .isEqualTo(LocalDate.of(2026, 11, 30));
    }

    @Test
    void unknownStatusTakesFirstUpcomingInWholeOrder() {
        var schedule = List.of(
            day("CONTRACT", null, "2026-12-01"),
            day("DOC_TARGET_ANNOUNCE", null, "2026-10-01"),
            day("WINNER_ANNOUNCE", null, "2026-11-20"));
        assertThat(NextScheduleRule.find(ApplicationStatus.UNKNOWN, null, schedule, TODAY).orElseThrow().event())
            .isEqualTo("WINNER_ANNOUNCE");
    }

    @Test
    void contractedHasNoNextSchedule() {
        var schedule = List.of(day("CONTRACT", null, "2026-12-01"));
        assertThat(NextScheduleRule.find(ApplicationStatus.CONTRACTED, null, schedule, TODAY)).isEmpty();
        assertThat(NextScheduleRule.findCandidateEvents(ApplicationStatus.CONTRACTED)).isEmpty();
    }

    @Test
    void upcomingWithStatusCandidatesMatchesFindAndCanSkipAnEvent() {
        var schedule = List.of(
            day("DOC_SUBMIT", null, "2026-11-10"),
            day("WINNER_ANNOUNCE", null, "2026-11-20"));
        var candidates = NextScheduleRule.findCandidateEvents(ApplicationStatus.DOCUMENT_TARGET);
        assertThat(candidates).containsExactly("DOC_SUBMIT", "WINNER_ANNOUNCE");
        assertThat(NextScheduleRule.findUpcoming(candidates, null, schedule, TODAY))
            .isEqualTo(NextScheduleRule.find(ApplicationStatus.DOCUMENT_TARGET, null, schedule, TODAY));
        assertThat(NextScheduleRule.findUpcoming(List.of("WINNER_ANNOUNCE"), null, schedule, TODAY)
            .orElseThrow().event()).isEqualTo("WINNER_ANNOUNCE");
    }

    @Test
    void displayOfOneEntryShowsPeriodEndAndNoDateWhenNotFixed() {
        var period = NextScheduleRule.NextSchedule.of(new ScheduleEntry("CONTRACT", null, "FIXED",
            LocalDate.of(2027, 2, 10), null, LocalDate.of(2027, 2, 16), null, "계약"));
        assertThat(period.point()).isEqualTo("END");
        assertThat(period.date()).isEqualTo(LocalDate.of(2027, 2, 16));
        var individual = NextScheduleRule.NextSchedule.of(new ScheduleEntry("CONTRACT", null, "INDIVIDUAL_NOTICE",
            null, null, null, null, "계약 개별 안내"));
        assertThat(individual.date()).isNull();
        assertThat(individual.point()).isNull();
    }

    private static ScheduleEntry day(String event, @Nullable String trackId, String date) {
        return new ScheduleEntry(event, trackId, "FIXED", LocalDate.parse(date), null, null, null, event);
    }
}
