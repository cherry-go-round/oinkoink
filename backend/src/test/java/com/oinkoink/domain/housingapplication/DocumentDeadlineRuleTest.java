package com.oinkoink.domain.housingapplication;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDeadlineRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule.NextSchedule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;

class DocumentDeadlineRuleTest {
    private static final ScheduleEntry COMMON_SUBMIT = submit(null, LocalDate.of(2026, 10, 28), "공통 서류제출");
    private static final ScheduleEntry TRACK_SUBMIT = submit("AT-1", LocalDate.of(2026, 10, 30), "청년 서류제출");

    @Test
    void reviewStageUsesTheDocumentSubmitEnd() {
        NextSchedule deadline = DocumentDeadlineRule.findDeadline(DocumentStage.REVIEW, null,
            List.of(COMMON_SUBMIT)).orElseThrow();

        assertThat(deadline.event()).isEqualTo("DOC_SUBMIT");
        assertThat(deadline.point()).isEqualTo("END");
        assertThat(deadline.date()).isEqualTo(LocalDate.of(2026, 10, 28));
        assertThat(deadline.time()).isEqualTo(LocalTime.of(16, 0));
    }

    @Test
    void recordedTrackComesBeforeTheCommonSchedule() {
        assertThat(DocumentDeadlineRule.findDeadline(DocumentStage.REVIEW, "AT-1",
            List.of(COMMON_SUBMIT, TRACK_SUBMIT))).get().extracting(NextSchedule::sourceLabel).isEqualTo("청년 서류제출");
        assertThat(DocumentDeadlineRule.findDeadline(DocumentStage.REVIEW, "AT-2",
            List.of(COMMON_SUBMIT, TRACK_SUBMIT))).get().extracting(NextSchedule::sourceLabel).isEqualTo("공통 서류제출");
    }

    @Test
    void undecidedDateIsNotMadeUp() {
        ScheduleEntry contract = new ScheduleEntry("CONTRACT", null, "INDIVIDUAL_NOTICE", null, null, null, null,
            "계약체결 개별 안내");

        NextSchedule deadline = DocumentDeadlineRule.findDeadline(DocumentStage.CONTRACT, null, List.of(contract))
            .orElseThrow();

        assertThat(deadline.dateStatus()).isEqualTo("INDIVIDUAL_NOTICE");
        assertThat(deadline.date()).isNull();
    }

    @Test
    void afterHousingAndMissingScheduleHaveNoDeadline() {
        assertThat(DocumentDeadlineRule.findDeadline(DocumentStage.AFTER_HOUSING, null, List.of(COMMON_SUBMIT)))
            .isEmpty();
        assertThat(DocumentDeadlineRule.findDeadline(DocumentStage.CONTRACT, null, List.of(COMMON_SUBMIT))).isEmpty();
    }

    private static ScheduleEntry submit(@Nullable String trackId, LocalDate end, String label) {
        return new ScheduleEntry("DOC_SUBMIT", trackId, "FIXED", end.minusDays(1), LocalTime.of(10, 0), end,
            LocalTime.of(16, 0), label);
    }
}
