package com.oinkoink.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.oinkoink.domain.notification.deadline.application.DeadlineCandidateService;
import com.oinkoink.domain.notification.deadline.application.DeadlineCandidateService.Deadline;
import com.oinkoink.domain.notification.deadline.application.DeadlineMessage;
import com.oinkoink.domain.notification.deadline.application.DeadlineNotificationScheduler;
import com.oinkoink.domain.notification.deadline.application.DeadlineSnapshotService;
import com.oinkoink.domain.notification.deadline.application.DeadlineTargetQueryRepository;
import com.oinkoink.domain.notification.deadline.application.DeadlineTargetQueryRepository.Target;
import com.oinkoink.domain.notification.deadline.infrastructure.DeadlineSnapshotDao;
import com.oinkoink.domain.notification.delivery.application.PushDeliveryService;
import com.oinkoink.domain.notification.delivery.application.PushNotification;
import com.oinkoink.domain.notification.delivery.application.PushNotification.Type;

class DeadlineNotificationSchedulerTest {
    @Test
    void selectsOnlyThreeDaysAndEligibleSameDayAtKoreanDateBoundary() {
        var applications = mock(DeadlineTargetQueryRepository.class);
        var candidates = mock(DeadlineCandidateService.class);
        var repository = mock(DeadlineSnapshotDao.class);
        var snapshots = new DeadlineSnapshotService(applications, candidates, repository);
        LocalDate today = LocalDate.of(2026, 11, 10);
        when(repository.start(today)).thenReturn(true);
        when(applications.findTargets()).thenReturn(List.of(new Target(3, 5)));
        when(candidates.findDeadlines(3, 5)).thenReturn(List.of(
            new Deadline(Type.DOCUMENT_DEADLINE, "A", today.plusDays(3), LocalTime.NOON),
            new Deadline(Type.DOCUMENT_DEADLINE, "B", today, null),
            new Deadline(Type.DOCUMENT_DEADLINE, "C", today, LocalTime.of(9, 1)),
            new Deadline(Type.DOCUMENT_DEADLINE, "D", today, LocalTime.of(9, 0)),
            new Deadline(Type.DOCUMENT_DEADLINE, "E", today, LocalTime.of(8, 59)),
            new Deadline(Type.APPLICATION_DEADLINE, "G", today, LocalTime.of(8, 0)),
            new Deadline(Type.APPLICATION_DEADLINE, "F", today.plusDays(2), null)));

        snapshots.capture(today);

        verify(repository, times(4)).save(any(), any());
    }

    @Test
    void laterRunReadsSnapshotWithoutDiscoveringNewTargets() {
        var snapshots = mock(DeadlineSnapshotService.class);
        var candidates = mock(DeadlineCandidateService.class);
        var delivery = mock(PushDeliveryService.class);
        Clock clock = Clock.fixed(Instant.parse("2026-11-10T00:01:00Z"), ZoneId.of("Asia/Seoul"));
        var scheduler = new DeadlineNotificationScheduler(snapshots, candidates, delivery, clock);
        scheduler.sendDeadlines();
        verify(snapshots, times(0)).capture(any());
        verify(snapshots).find(LocalDate.of(2026, 11, 10));
    }

    @Test
    void enqueuesWithCurrentMessageOrKeepsDefaultWhenNoneMatches() {
        var snapshots = mock(DeadlineSnapshotService.class);
        var candidates = mock(DeadlineCandidateService.class);
        var delivery = mock(PushDeliveryService.class);
        Clock clock = Clock.fixed(Instant.parse("2026-11-10T00:01:00Z"), ZoneId.of("Asia/Seoul"));
        LocalDate today = LocalDate.of(2026, 11, 10);
        var matched = new PushNotification(3, "deadline:v1:a", Type.DOCUMENT_DEADLINE, "기본", "기본 본문", "5", null);
        var unmatched = new PushNotification(3, "deadline:v1:b", Type.DOCUMENT_DEADLINE, "기본", "기본 본문", "6", null);
        when(snapshots.find(today)).thenReturn(List.of(matched, unmatched));
        when(candidates.isEligible(any())).thenReturn(true);
        when(candidates.findMessage(matched, today)).thenReturn(Optional.of(new DeadlineMessage("제목", "본문")));
        when(candidates.findMessage(unmatched, today)).thenReturn(Optional.empty());

        new DeadlineNotificationScheduler(snapshots, candidates, delivery, clock).sendDeadlines();

        verify(delivery).enqueue(new PushNotification(3, "deadline:v1:a", Type.DOCUMENT_DEADLINE, "제목", "본문",
            "5", null));
        verify(delivery).enqueue(unmatched);
    }

    @Test
    void shortPeriodSkipsEarlyReminderAndSameDayUsesOneLogicalKey() {
        var applications = mock(DeadlineTargetQueryRepository.class);
        var candidates = mock(DeadlineCandidateService.class);
        var repository = mock(DeadlineSnapshotDao.class);
        var snapshots = new DeadlineSnapshotService(applications, candidates, repository);
        LocalDate start = LocalDate.of(2026, 10, 16);
        var startEvent = new Deadline(Type.APPLICATION_DEADLINE, "DOC_SUBMIT", start, null);
        var document = new Deadline(Type.DOCUMENT_DEADLINE, "DOC_SUBMIT", start, null, start, null);
        when(repository.start(start)).thenReturn(true);
        when(applications.findTargets()).thenReturn(List.of(new Target(3, 5)));
        when(candidates.findDeadlines(3, 5)).thenReturn(List.of(startEvent, document));
        snapshots.capture(start);
        var saved = ArgumentCaptor.forClass(PushNotification.class);
        verify(repository, times(2)).save(any(), saved.capture());
        assertThat(saved.getAllValues()).extracting(PushNotification::deduplicationKey)
            .containsOnly(document.sharedKey(5));

        LocalDate earlier = start.minusDays(3);
        when(repository.start(earlier)).thenReturn(true);
        snapshots.capture(earlier);
        verify(repository, times(2)).save(any(), any());
    }

    @Test
    void threeDayReminderOnStartIsCombinedAndLaterReminderStaysSeparate() {
        var applications = mock(DeadlineTargetQueryRepository.class);
        var candidates = mock(DeadlineCandidateService.class);
        var repository = mock(DeadlineSnapshotDao.class);
        var snapshots = new DeadlineSnapshotService(applications, candidates, repository);
        LocalDate start = LocalDate.of(2026, 10, 16);
        var startEvent = new Deadline(Type.APPLICATION_DEADLINE, "DOC_SUBMIT", start, null);
        var document = new Deadline(Type.DOCUMENT_DEADLINE, "DOC_SUBMIT", start.plusDays(3), null, start, null);
        when(repository.start(start)).thenReturn(true);
        when(applications.findTargets()).thenReturn(List.of(new Target(3, 5)));
        when(candidates.findDeadlines(3, 5)).thenReturn(List.of(startEvent, document));
        snapshots.capture(start);
        var saved = ArgumentCaptor.forClass(PushNotification.class);
        verify(repository, times(2)).save(any(), saved.capture());
        assertThat(saved.getAllValues()).extracting(PushNotification::deduplicationKey)
            .containsOnly(document.sharedKey(5));

        var later = start.plusDays(1);
        var longer = new Deadline(Type.DOCUMENT_DEADLINE, "DOC_SUBMIT", start.plusDays(4), null, start, null);
        when(repository.start(later)).thenReturn(true);
        when(candidates.findDeadlines(3, 5)).thenReturn(List.of(startEvent, longer));
        snapshots.capture(later);
        verify(repository).save(later, new PushNotification(3, longer.key(5, "D3"), Type.DOCUMENT_DEADLINE,
            "신청 일정 알림", "신청 기록에서 일정을 확인해 주세요.", "5", null));
    }
}
