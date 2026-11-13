package com.oinkoink.domain.notification.deadline.application;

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
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.DocumentSubmissionQueryRepository.Submission;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDeadlineRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentStageRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ApplicationFlowRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule.NextSchedule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notification.delivery.application.PushNotification;
import com.oinkoink.domain.notification.settings.application.NotificationPreferencesService;

/** 현재 신청과 공고에서 기한 알림 대상을 계산한다. */
@Service
@Transactional(readOnly = true)
public class DeadlineCandidateService {
    private static final List<String> ROUNDS = List.of("START", "D3", "D0");
    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final DocumentSubmissionQueryRepository submissionQueryRepository;
    private final NoticeQueryRepository noticeQueryRepository;
    private final NotificationPreferencesService preferences;
    private final Clock clock;

    public DeadlineCandidateService(ApplicationRecordQueryRepository recordQueryRepository,
        DocumentSubmissionQueryRepository submissionQueryRepository, NoticeQueryRepository noticeQueryRepository,
        NotificationPreferencesService preferences, Clock clock) {
        this.recordQueryRepository = recordQueryRepository;
        this.submissionQueryRepository = submissionQueryRepository;
        this.noticeQueryRepository = noticeQueryRepository;
        this.preferences = preferences;
        this.clock = clock;
    }

    public List<Deadline> findDeadlines(long memberId, long applicationId) {
        var record = recordQueryRepository.findRecord(memberId, applicationId).orElse(null);
        if (record == null || record.completed() || "CONTRACTED".equals(record.summary().status())) {
            return List.of();
        }
        var card = record.summary();
        String noticeId = card.noticeId();
        if (noticeId == null) {
            return List.of();
        }
        var version = noticeQueryRepository.findCurrentVersion(noticeId).orElse(null);
        if (version == null || version.ruleRevision() == null || "CANCELLED".equals(version.postStatus())) {
            return List.of();
        }
        List<ScheduleEntry> schedule = noticeQueryRepository
            .findSchedule(version.noticeVersionId(), version.ruleRevision())
            .stream().map(item -> new ScheduleEntry(item.event(), item.trackId(), item.dateStatus(), item.startDate(),
                item.startTime(), item.endDate(), item.endTime(), item.sourceLabel())).toList();
        var stage = DocumentStageRule.findCurrentStage(ApplicationStatus.valueOf(card.status()),
            ApplicationFlowRule.decide(version.supplyFrame(), schedule));
        var submittedStages = submissionQueryRepository.findSubmissions(applicationId).stream()
            .map(Submission::stage).toList();
        boolean submitted = submittedStages.contains(stage.name());
        var documentDeadline = DocumentDeadlineRule.findDeadline(stage, card.trackId(), schedule);
        // 일정과 제출 상태를 함께 비교해 알림 후보를 만든다.
        //noinspection ExtractMethodRecommender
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
                        entry.startDate(), entry.startTime(), null, null, card.title()));
                }
            }
        }
        if (!submitted) {
            documentDeadline.ifPresent(deadline -> {
                ScheduleEntry source = schedule.stream()
                    .filter(entry -> entry.trackId() == null || entry.trackId().equals(card.trackId()))
                    .filter(entry -> NextSchedule.of(entry).equals(deadline))
                    .min(Comparator.comparing(entry -> !Objects.equals(entry.trackId(), card.trackId())))
                    .orElse(null);
                add(result, deadline, source, card.title());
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
                        && deadlines.stream().anyMatch(item::matchesStart)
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

    /**
     * 발송 작업에 넣을 제목·본문. 키가 맞는 지금 일정과 신청 기록의 공고 이름으로 만든다.
     * 기한 알림 키가 아니거나 맞는 일정이 없으면 빈 값이다.
     */
    public Optional<DeadlineMessage> findMessage(PushNotification notification, LocalDate today) {
        String key = notification.deduplicationKey();
        if (!key.startsWith("deadline:v1:") && !key.startsWith("deadline:shared:")) {
            return Optional.empty();
        }
        long applicationId;
        try {
            applicationId = Long.parseLong(notification.applicationId());
        } catch (NumberFormatException exception) {
            return Optional.empty();
        }
        for (Deadline deadline : findDeadlines(notification.memberId(), applicationId)) {
            if (deadline.type() == PushNotification.Type.DOCUMENT_DEADLINE
                && deadline.sharedKey(applicationId).equals(key)) {
                return Optional.of(DeadlineMessage.create(today, deadline, "START", deadline));
            }
            for (String round : ROUNDS) {
                if (deadline.key(applicationId, round).equals(key)) {
                    return Optional.of(DeadlineMessage.create(today, deadline, round, null));
                }
            }
        }
        return Optional.empty();
    }

    private static void add(List<Deadline> result, NextSchedule schedule, @Nullable ScheduleEntry source,
        String noticeTitle) {
        if ("FIXED".equals(schedule.dateStatus()) && schedule.date() != null) {
            result.add(new Deadline(PushNotification.Type.DOCUMENT_DEADLINE, schedule.event(), schedule.date(),
                schedule.time(), source == null ? null : source.startDate(),
                source == null ? null : source.startTime(), noticeTitle));
        }
    }

    /**
     * 알림 대상 일정.
     *
     * @param noticeTitle 신청 기록의 공고 이름. 알림 본문에 쓴다. 키와 대상 비교에는 쓰지 않는다
     */
    public record Deadline(PushNotification.Type type, String event, LocalDate date, @Nullable LocalTime time,
        @Nullable LocalDate startDate, @Nullable LocalTime startTime, @Nullable String noticeTitle) {
        public Deadline(PushNotification.Type type, String event, LocalDate date, @Nullable LocalTime time) {
            this(type, event, date, time, null, null, null);
        }

        public Deadline(PushNotification.Type type, String event, LocalDate date, @Nullable LocalTime time,
            @Nullable LocalDate startDate, @Nullable LocalTime startTime) {
            this(type, event, date, time, startDate, startTime, null);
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
