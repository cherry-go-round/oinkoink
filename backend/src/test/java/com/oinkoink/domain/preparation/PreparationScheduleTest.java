package com.oinkoink.domain.preparation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.notice.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.ScheduleItem;
import com.oinkoink.domain.preparation.application.CustomTaskService;
import com.oinkoink.domain.preparation.application.PreparationScheduleService;
import com.oinkoink.domain.preparation.application.dto.response.CustomTask;
import com.oinkoink.domain.preparation.domain.SchedulePoint;

class PreparationScheduleTest {
    private static final LocalDate DAY = LocalDate.of(2026, 11, 5);

    @Test
    void endpointsAndUncertainDatesDoNotInventDatesOrTimes() {
        var points = SchedulePoint.findPoints("FIXED", DAY.minusDays(1), null, DAY,
            LocalTime.of(16, 0), DAY, DAY);
        assertThat(points).containsExactly(new SchedulePoint(DAY, LocalTime.of(16, 0), "END"));
        assertThat(SchedulePoint.findPoints("FIXED", DAY, null, DAY, null, DAY, DAY))
            .containsExactly(new SchedulePoint(DAY, null, null));
        for (String status : List.of("TBD", "INDIVIDUAL_NOTICE")) {
            assertThat(SchedulePoint.findPoints(status, DAY, null, DAY, null, DAY, DAY)).isEmpty();
        }
        assertThat(SchedulePoint.findPoints("FIXED", null, null, null, null, DAY, DAY)).isEmpty();
    }

    @Test
    void currentRevisionAndOwnedTasksAreCombinedWithoutDuplicatesOrWrites() {
        var cards = mock(ApplicationRecordQueryRepository.class);
        var notices = mock(NoticeQueryRepository.class);
        var tasks = mock(CustomTaskService.class);
        var card = new RecordSummary(1, "n", "LH", "공고", "SUBMITTED", null, null, "t");
        when(cards.findActiveSummaries(7)).thenReturn(List.of(card, card));
        when(notices.findCurrentVersion("n")).thenReturn(Optional.of(new NoticeVersion(
            1, "n", "url", 20, "v2", 2, DAY, 3, "COMPLETE", "ACTIVE", "COMPLETE", "UNIT")));
        when(notices.findSchedule(20, 3)).thenReturn(List.of(
            new ScheduleItem("s", "DOC_SUBMIT", null, null, "FIXED", DAY, null, null, null, "서류 마감"),
            new ScheduleItem("other", "APPLY", "other", null, "FIXED", DAY, null, null, null, "다른 구분")));
        when(tasks.findTasks(7, DAY, DAY)).thenReturn(List.of(
            new CustomTask("1", "CUSTOM", "직접 할 일", DAY, null, null, null, true),
            new CustomTask("2", "CUSTOM", "기한 없음", null, null, null, null, false)));
        var service = new PreparationScheduleService(cards, notices, tasks);
        var events = service.findSchedules(7, DAY, DAY).events();
        assertThat(events).hasSize(2);
        assertThat(events).extracting(e -> e.source()).containsExactly("CUSTOM", "NOTICE");
        assertThat(events.getFirst().completed()).isTrue();
        assertThat(events).allSatisfy(e -> assertThat(e.time()).isNull());
        verify(cards).findActiveSummaries(7);
        assertThat(service.findSchedules(8, DAY, DAY).events()).isEmpty();
    }

    @Test
    void cancelledNoticeDoesNotHideCustomTasks() {
        var cards = mock(ApplicationRecordQueryRepository.class);
        var notices = mock(NoticeQueryRepository.class);
        var tasks = mock(CustomTaskService.class);
        when(cards.findActiveSummaries(7)).thenReturn(List.of(
            new RecordSummary(1, "n", null, "취소", "SUBMITTED", null, null, null)));
        when(notices.findCurrentVersion("n")).thenReturn(Optional.of(new NoticeVersion(
            1, "n", "url", 20, "v2", 2, DAY, 3, "COMPLETE", "CANCELLED", "COMPLETE", null)));
        when(tasks.findTasks(7, DAY, DAY)).thenReturn(List.of(
            new CustomTask("1", "CUSTOM", "유지", DAY, null, null, "1", false)));
        assertThat(new PreparationScheduleService(cards, notices, tasks).findSchedules(7, DAY, DAY).events())
            .singleElement().satisfies(e -> assertThat(e.title()).isEqualTo("유지"));
    }
}
