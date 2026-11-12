package com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;

class ApplicationFlowRuleTest {
    @Test
    void unknownFrameHasNoFlowAndSearchIsHousingSearch() {
        assertThat(ApplicationFlowRule.decide(null, List.of())).isNull();
        assertThat(ApplicationFlowRule.decide("OTHER", List.of())).isNull();
        assertThat(ApplicationFlowRule.decide("SEARCH", List.of(fixed("WINNER_ANNOUNCE", "2027-01-01"))))
            .isEqualTo(ApplicationFlow.HOUSING_SEARCH);
    }

    @Test
    void unknownProcedureFallsBackToStandard() {
        assertThat(ApplicationFlowRule.decide("UNIT", List.of())).isEqualTo(ApplicationFlow.STANDARD);
    }

    @Test
    void documentTargetAnnouncementMeansStandard() {
        var schedule = List.of(fixed("WINNER_ANNOUNCE", "2026-10-01"), fixed("DOC_TARGET_ANNOUNCE", "2026-11-01"));
        assertThat(ApplicationFlowRule.decide("COMPLEX", schedule)).isEqualTo(ApplicationFlow.STANDARD);
    }

    @Test
    void comparesFixedStartDatesBeforeListedOrder() {
        var documentsFirst = List.of(fixed("WINNER_ANNOUNCE", "2026-12-01"), fixed("DOC_SUBMIT", "2026-11-01"));
        assertThat(ApplicationFlowRule.decide("COMPLEX", documentsFirst)).isEqualTo(ApplicationFlow.STANDARD);
        var winnerFirst = List.of(fixed("DOC_SUBMIT", "2026-12-01"), fixed("WINNER_ANNOUNCE", "2026-11-01"));
        assertThat(ApplicationFlowRule.decide("COMPLEX", winnerFirst))
            .isEqualTo(ApplicationFlow.STANDARD_NO_DOC_TARGET);
    }

    @Test
    void usesListedOrderWhenDateIsNotFixed() {
        var documentsFirst = List.of(undated("DOC_SUBMIT"), fixed("WINNER_ANNOUNCE", "2026-11-01"));
        assertThat(ApplicationFlowRule.decide("UNIT", documentsFirst)).isEqualTo(ApplicationFlow.STANDARD);
        var winnerFirst = List.of(undated("WINNER_ANNOUNCE"), fixed("DOC_SUBMIT", "2026-11-01"));
        assertThat(ApplicationFlowRule.decide("UNIT", winnerFirst)).isEqualTo(ApplicationFlow.STANDARD_NO_DOC_TARGET);
    }

    @Test
    void missingDocumentSubmissionIsNoDocumentTarget() {
        assertThat(ApplicationFlowRule.decide("UNIT", List.of(fixed("WINNER_ANNOUNCE", "2026-11-01"))))
            .isEqualTo(ApplicationFlow.STANDARD_NO_DOC_TARGET);
    }

    @Test
    void noDocumentTargetFlowHidesDocumentTargetStatus() {
        assertThat(ApplicationFlow.STANDARD_NO_DOC_TARGET.allows(ApplicationStatus.DOCUMENT_TARGET)).isFalse();
        assertThat(ApplicationFlow.STANDARD_NO_DOC_TARGET.allows(ApplicationStatus.SELECTED)).isTrue();
        assertThat(ApplicationFlow.STANDARD_NO_DOC_TARGET.allows(ApplicationStatus.RESERVE)).isTrue();
    }

    private static ScheduleEntry fixed(String event, String date) {
        return entry(event, "FIXED", LocalDate.parse(date));
    }

    private static ScheduleEntry undated(String event) {
        return entry(event, "INDIVIDUAL_NOTICE", null);
    }

    private static ScheduleEntry entry(String event, String dateStatus, @Nullable LocalDate date) {
        return new ScheduleEntry(event, null, dateStatus, date, null, null, null, event);
    }
}
