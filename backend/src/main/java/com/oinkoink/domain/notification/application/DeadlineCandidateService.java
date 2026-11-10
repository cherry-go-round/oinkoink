package com.oinkoink.domain.notification.application;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.application.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.housingapplication.domain.ApplicationFlowRule;
import com.oinkoink.domain.housingapplication.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.domain.DocumentDeadlineRule;
import com.oinkoink.domain.housingapplication.domain.DocumentStageRule;
import com.oinkoink.domain.housingapplication.domain.NextScheduleRule.NextSchedule;
import com.oinkoink.domain.housingapplication.domain.ScheduleEntry;
import com.oinkoink.domain.notice.application.NoticeQueryRepository;

/** 현재 신청과 공고에서 기한 알림 대상을 계산한다. */
@Service
@Transactional(readOnly = true)
public class DeadlineCandidateService {
    private final ApplicationRecordQueryRepository applications;
    private final DocumentSubmissionQueryRepository submissions;
    private final NoticeQueryRepository notices;
    private final NotificationPreferencesService preferences;
    private final Clock clock;

    public DeadlineCandidateService(ApplicationRecordQueryRepository applications,
        DocumentSubmissionQueryRepository submissions, NoticeQueryRepository notices,
        NotificationPreferencesService preferences, Clock clock) {
        this.applications = applications;
        this.submissions = submissions;
        this.notices = notices;
        this.preferences = preferences;
        this.clock = clock;
    }

    public List<Deadline> findDeadlines(long memberId, long applicationId) {
        var record = applications.findRecord(memberId, applicationId).orElse(null);
        if (record == null || record.completed() || "CONTRACTED".equals(record.summary().status())) {
            return List.of();
        }
        var card = record.summary();
        String noticeId = card.noticeId();
        if (noticeId == null) {
            return List.of();
        }
        var version = notices.findCurrentVersion(noticeId).orElse(null);
        if (version == null || version.ruleRevision() == null || "CANCELLED".equals(version.postStatus())) {
            return List.of();
        }
        List<ScheduleEntry> schedule = notices.findSchedule(version.noticeVersionId(), version.ruleRevision())
            .stream().map(item -> new ScheduleEntry(item.event(), item.trackId(), item.dateStatus(), item.startDate(),
                item.startTime(), item.endDate(), item.endTime(), item.sourceLabel())).toList();
        var stage = DocumentStageRule.findCurrentStage(ApplicationStatus.valueOf(card.status()),
            ApplicationFlowRule.decide(version.supplyFrame(), schedule));
        var submittedStages = submissions.findSubmissions(applicationId).stream().map(item -> item.stage()).toList();
        boolean submitted = submittedStages.contains(stage.name());
        var documentDeadline = DocumentDeadlineRule.findDeadline(stage, card.trackId(), schedule);
        List<Deadline> result = new ArrayList<>();
        for (ScheduleEntry entry : schedule) {
            boolean alreadySubmitted = switch (entry.event()) {
                case "APPLY" -> submittedStages.contains("APPLY");
                case "DOC_SUBMIT" -> submittedStages.contains("REVIEW");
                case "CONTRACT" -> submittedStages.contains("CONTRACT");
                default -> false;
            };
            if ((entry.trackId() == null || entry.trackId().equals(card.trackId())) && !alreadySubmitted) {
                if ("FIXED".equals(entry.dateStatus()) && entry.startDate() != null) {
                    result.add(new Deadline(PushNotification.Type.APPLICATION_DEADLINE, entry.event(),
                        entry.startDate(), entry.startTime()));
                }
            }
        }
        if (!submitted) {
            documentDeadline.ifPresent(deadline -> {
                ScheduleEntry source = schedule.stream()
                    .filter(entry -> entry.trackId() == null || entry.trackId().equals(card.trackId()))
                    .filter(entry -> NextSchedule.of(entry).equals(deadline))
                    .sorted(Comparator.comparing(entry -> !Objects.equals(entry.trackId(), card.trackId())))
                    .findFirst().orElse(null);
                add(result, deadline, source);
            });
        }
        return result.stream().distinct().toList();
    }

    /** 이 기능의 작업만 현재 대상과 비교한다. 다른 종류의 발송 작업은 기존 처리에 맡긴다. */
    public boolean isEligible(PushNotification notification) {
        String key = notification.deduplicationKey();
        if (!key.startsWith("deadline:v1:") && !key.startsWith("deadline:shared:")) {
            return true;
        }
        try {
            long applicationId = Long.parseLong(notification.applicationId());
            ZonedDateTime now = ZonedDateTime.now(clock);
            List<Deadline> deadlines = findDeadlines(notification.memberId(), applicationId);
            if (key.startsWith("deadline:shared:")) {
                var setting = preferences.getPreferences(notification.memberId());
                return deadlines.stream().filter(item -> item.type() == PushNotification.Type.DOCUMENT_DEADLINE)
                    .anyMatch(item -> item.sharedKey(applicationId).equals(key)
                        && deadlines.stream().anyMatch(start -> item.matchesStart(start))
                        && ((setting.applicationSchedule() && now.toLocalDate().equals(item.startDate()))
                            || (setting.documentDeadline() && !item.date().isBefore(now.toLocalDate())
                            && (!item.date().equals(now.toLocalDate()) || item.time() == null
                                || item.time().isAfter(now.toLocalTime())))));
            }
            return deadlines.stream()
                .anyMatch(deadline -> deadline.type() == notification.type()
                    && !deadline.date().isBefore(now.toLocalDate())
                    && (deadline.type() == PushNotification.Type.APPLICATION_DEADLINE
                        || !deadline.date().equals(now.toLocalDate()) || deadline.time() == null
                        || deadline.time().isAfter(now.toLocalTime()))
                    && (deadline.type() == PushNotification.Type.APPLICATION_DEADLINE
                        ? deadline.key(applicationId, "START").equals(key)
                        : deadline.key(applicationId, "D3").equals(key)
                            || deadline.key(applicationId, "D0").equals(key)));
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }

    private static void add(List<Deadline> result, NextSchedule schedule, @Nullable ScheduleEntry source) {
        if ("FIXED".equals(schedule.dateStatus()) && schedule.date() != null) {
            result.add(new Deadline(PushNotification.Type.DOCUMENT_DEADLINE, schedule.event(), schedule.date(),
                schedule.time(), source == null ? null : source.startDate(),
                source == null ? null : source.startTime()));
        }
    }

    public record Deadline(PushNotification.Type type, String event, LocalDate date, @Nullable LocalTime time,
        @Nullable LocalDate startDate, @Nullable LocalTime startTime) {
        public Deadline(PushNotification.Type type, String event, LocalDate date, @Nullable LocalTime time) {
            this(type, event, date, time, null, null);
        }

        public String key(long applicationId, String round) {
            String encodedEvent = Base64.getUrlEncoder().withoutPadding().encodeToString(
                event.getBytes(StandardCharsets.UTF_8));
            return "deadline:v1:" + applicationId + ":" + type.name() + ":" + encodedEvent + ":" + date + ":"
                + (time == null ? "none" : time.toString()) + ":" + round;
        }

        public boolean matchesStart(Deadline other) {
            return other.type() == PushNotification.Type.APPLICATION_DEADLINE && event.equals(other.event())
                && Objects.equals(startDate, other.date()) && Objects.equals(startTime, other.time());
        }

        public String sharedKey(long applicationId) {
            String encodedEvent = Base64.getUrlEncoder().withoutPadding().encodeToString(
                event.getBytes(StandardCharsets.UTF_8));
            return "deadline:shared:" + applicationId + ":" + encodedEvent + ":" + startDate + ":"
                + (startTime == null ? "none" : startTime.toString()) + ":" + date + ":"
                + (time == null ? "none" : time.toString());
        }
    }
}
