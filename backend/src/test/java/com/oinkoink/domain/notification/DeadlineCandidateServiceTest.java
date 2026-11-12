package com.oinkoink.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordDetail;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.DocumentSubmissionQueryRepository.Submission;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.ScheduleItem;
import com.oinkoink.domain.notification.deadline.application.DeadlineCandidateService;
import com.oinkoink.domain.notification.deadline.application.DeadlineMessage;
import com.oinkoink.domain.notification.delivery.application.PushNotification;
import com.oinkoink.domain.notification.delivery.application.PushNotification.Type;
import com.oinkoink.domain.notification.settings.application.NotificationPreferencesService;
import com.oinkoink.domain.notification.settings.application.dto.response.NotificationPreferencesResponse;

class DeadlineCandidateServiceTest {
    @Test
    void currentVersionSubmissionAndCompletionControlQueuedDeadline() {
        var applications = mock(ApplicationRecordQueryRepository.class);
        var submissions = mock(DocumentSubmissionQueryRepository.class);
        var notices = mock(NoticeQueryRepository.class);
        var preferences = mock(NotificationPreferencesService.class);
        var service = new DeadlineCandidateService(applications, submissions, notices,
            preferences, Clock.fixed(Instant.parse("2026-11-13T00:00:00Z"), ZoneId.of("Asia/Seoul")));
        var summary = new RecordSummary(5, "notice", null, "title", "DOCUMENT_TARGET", null, null, null);
        var record = new RecordDetail(summary, false, null, OffsetDateTime.parse("2026-11-10T09:00:00+09:00"),
            null, null);
        var version = new NoticeVersion(1, "notice", "url", 2, "v2", 2, null, 1,
            "COLLECTED", "ACTIVE", null, null);
        LocalDate date = LocalDate.of(2026, 11, 13);
        var fixed = new ScheduleItem("1", "DOC_SUBMIT", null, null, "FIXED", date, null, date, null, "마감");
        var unknown = new ScheduleItem("2", "CONTRACT", null, null, "TBD", null, null, null, null, "미정");
        var individual = new ScheduleItem("3", "CONTRACT", null, null, "INDIVIDUAL_NOTICE", null, null,
            null, null, "개별 안내");
        var otherTrack = new ScheduleItem("4", "WINNER_ANNOUNCE", "other", null, "FIXED", date, null,
            date, null, "다른 신청 구분");
        when(applications.findRecord(3, 5)).thenReturn(Optional.of(record));
        when(notices.findCurrentVersion("notice")).thenReturn(Optional.of(version));
        when(notices.findSchedule(2, 1)).thenReturn(List.of(fixed, unknown, individual, otherTrack));
        when(submissions.findSubmissions(5)).thenReturn(List.of());

        var deadline = service.findDeadlines(3, 5).stream().filter(item -> item.type() == Type.DOCUMENT_DEADLINE)
            .findFirst().orElseThrow();
        var notification = new PushNotification(3, deadline.key(5, "D3"), deadline.type(), "title", "body", "5", null);
        assertThat(service.isEligible(notification)).isTrue();
        assertThat(service.findMessage(notification, date.minusDays(3))).contains(
            new DeadlineMessage("서류 제출 마감 3일 전이에요", "title · 11.13 (금)까지"));
        assertThat(service.findDeadlines(3, 5)).hasSize(2).allMatch(item -> item.date().equals(date));
        var shared = new PushNotification(3, deadline.sharedKey(5), Type.APPLICATION_DEADLINE,
            "title", "body", "5", null);
        assertThat(service.findMessage(shared, date)).contains(
            new DeadlineMessage("오늘 서류 제출 시작·마감이에요", "title · 오늘까지"));
        assertThat(service.findMessage(new PushNotification(3, "manual-test:1", Type.DOCUMENT_DEADLINE,
            "title", "body", "5", null), date)).isEmpty();
        when(preferences.getPreferences(3)).thenReturn(new NotificationPreferencesResponse(true, true, false, false));
        assertThat(service.isEligible(shared)).isTrue();
        when(preferences.getPreferences(3)).thenReturn(new NotificationPreferencesResponse(true, false, true, false));
        assertThat(service.isEligible(shared)).isTrue();
        when(preferences.getPreferences(3)).thenReturn(new NotificationPreferencesResponse(true, false, false, false));
        assertThat(service.isEligible(shared)).isFalse();

        when(submissions.findSubmissions(5)).thenReturn(List.of(new Submission("REVIEW", null,
            OffsetDateTime.parse("2026-11-10T09:00:00+09:00"))));
        assertThat(service.isEligible(notification)).isFalse();
        when(submissions.findSubmissions(5)).thenReturn(List.of());
        when(notices.findSchedule(2, 1)).thenReturn(List.of(unknown));
        assertThat(service.isEligible(notification)).isFalse();
        when(notices.findCurrentVersion("notice")).thenReturn(Optional.of(new NoticeVersion(1, "notice", "url",
            2, "v2", 2, null, 1, "COLLECTED", "CANCELLED", null, null)));
        assertThat(service.findDeadlines(3, 5)).isEmpty();
        when(applications.findRecord(3, 5)).thenReturn(Optional.of(new RecordDetail(summary, true, null,
            OffsetDateTime.parse("2026-11-10T09:00:00+09:00"), null, null)));
        assertThat(service.findDeadlines(3, 5)).isEmpty();
    }
}
