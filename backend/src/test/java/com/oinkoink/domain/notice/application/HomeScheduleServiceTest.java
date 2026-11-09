package com.oinkoink.domain.notice.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.application.ActiveApplicationNoticeQueryRepository;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.ScheduleItem;
import com.oinkoink.domain.notice.application.dto.request.NoticeSearchServiceRequest;
import com.oinkoink.domain.notice.application.dto.response.HomeScheduleResponse;
import com.oinkoink.domain.notice.application.exception.InvalidNoticeFilterException;
import com.oinkoink.support.TestClocks;

class HomeScheduleServiceTest {
    private static final LocalDate DAY = LocalDate.of(2026, 11, 3);

    @Test
    void currentRevisionSchedulesAreSortedDeduplicatedWithoutLosingDifferentSourceItems() {
        var reader = mock(NoticeListQueryRepository.class);
        var query = mock(NoticeQueryRepository.class);
        var applications = mock(ActiveApplicationNoticeQueryRepository.class);
        var candidate = mock(NoticeCandidate.class, RETURNS_DEEP_STUBS);
        when(candidate.noticeId()).thenReturn("n");
        when(candidate.title()).thenReturn("[정정공고] 현재 제목");
        when(candidate.regionCoverage().regions()).thenReturn(List.of());
        when(candidate.recruitment().periods()).thenReturn(List.of());
        when(reader.findRegions()).thenReturn(List.of());
        when(reader.findNotices(NoticeSearchServiceRequest.empty())).thenReturn(List.of(candidate));
        when(applications.findNoticeIds(7)).thenReturn(Set.of(1L));
        when(query.findCurrentVersion("n")).thenReturn(Optional.of(new NoticeQueryRepository.NoticeVersion(
            1, "n", "url", 20, "v2", 2, DAY, 3, "COMPLETE", "ACTIVE", "COMPLETE", "UNIT")));
        var first = new ScheduleItem("s1", "DOC_SUBMIT", null, null, "FIXED", DAY, null, null, null, "서류");
        var second = new ScheduleItem("s2", "DOC_SUBMIT", null, null, "FIXED", DAY.minusDays(1),
            null, null, null, "서류");
        when(query.findSchedule(20, 3)).thenReturn(List.of(first, second, first));
        var service = new HomeScheduleService(reader, query, applications, TestClocks.DEFAULT);
        var result = service.findSchedules(7, DAY.minusDays(1), DAY, List.of());
        assertThat(result.events()).hasSize(2).extracting(HomeScheduleResponse.Event::date)
            .containsExactly(DAY.minusDays(1), DAY);
        assertThat(result.events()).allSatisfy(event -> {
            assertThat(event.noticeTitle()).isEqualTo("현재 제목");
            assertThat(event.isMyApplication()).isTrue();
        });
    }

    @Test
    void periodEndpointsAreInclusiveAndTimeIsNotInvented() {
        var item = new ScheduleItem("s1", "APPLY", null, null, "FIXED", DAY, null,
            DAY.plusDays(3), LocalTime.of(17, 0), "접수");
        var events = HomeScheduleService.toEvents("n", "공고", false, item, DAY, DAY.plusDays(3));
        assertThat(events).extracting(HomeScheduleResponse.Event::point).containsExactly("START", "END");
        assertThat(events.getFirst().time()).isNull();
        assertThat(events.getLast().time()).isEqualTo("17:00");
        assertThat(HomeScheduleService.toEvents("n", "공고", false, item, DAY.plusDays(1), DAY.plusDays(2)))
            .isEmpty();
    }

    @Test
    void singleDayAndUncertainDatesKeepTheirMeaning() {
        var fixed = new ScheduleItem("s1", "ANNOUNCE", null, null, "FIXED", DAY, null, null, null, "발표");
        assertThat(HomeScheduleService.toEvents("n", "공고", true, fixed, DAY, DAY)).singleElement()
            .satisfies(event -> {
                assertThat(event.point()).isNull();
                assertThat(event.isMyApplication()).isTrue();
            });
        for (String state : List.of("TBD", "INDIVIDUAL_NOTICE")) {
            var uncertain = new ScheduleItem("s1", "ANNOUNCE", null, null, state, DAY, null, null, null, "발표");
            assertThat(HomeScheduleService.toEvents("n", "공고", true, uncertain, DAY, DAY)).isEmpty();
        }
    }

    @Test
    void validatesThirtyOneInclusiveDaysAndReturnsKstEmptyResult() {
        var reader = mock(NoticeListQueryRepository.class);
        var applications = mock(ActiveApplicationNoticeQueryRepository.class);
        when(reader.findRegions()).thenReturn(List.of());
        when(reader.findNotices(NoticeSearchServiceRequest.empty())).thenReturn(List.of());
        when(applications.findNoticeIds(7)).thenReturn(Set.of());
        var service = new HomeScheduleService(reader, mock(NoticeQueryRepository.class), applications,
            TestClocks.DEFAULT);
        var result = service.findSchedules(7, DAY, DAY.plusDays(30), List.of());
        assertThat(result.events()).isEmpty();
        assertThat(result.asOf().getOffset()).isEqualTo(ZoneOffset.ofHours(9));
        assertThatThrownBy(() -> service.findSchedules(7, DAY, DAY.plusDays(31), List.of()))
            .isInstanceOf(InvalidNoticeFilterException.class);
        assertThatThrownBy(() -> service.findSchedules(7, DAY, DAY.minusDays(1), List.of()))
            .isInstanceOf(InvalidNoticeFilterException.class);
        for (String code : List.of("", "ALL", "서울", "99999")) {
            assertThatThrownBy(() -> service.findSchedules(7, DAY, DAY, List.of(code)))
                .isInstanceOf(InvalidNoticeFilterException.class);
        }
    }
}
