package com.oinkoink.domain.notification.deadline.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;

import com.oinkoink.domain.notification.delivery.application.PushDeliveryService;
import com.oinkoink.domain.notification.delivery.application.PushNotification;
import com.oinkoink.global.util.TimeZones;

/** 확정 기한을 매일 KST 아홉 시에 접수한다. */
public class DeadlineNotificationScheduler {
    private static final Logger log = LoggerFactory.getLogger(DeadlineNotificationScheduler.class);
    private static final LocalTime SEND_TIME = LocalTime.of(9, 0);
    private final DeadlineSnapshotService snapshots;
    private final DeadlineCandidateService candidates;
    private final PushDeliveryService delivery;
    private final Clock clock;

    public DeadlineNotificationScheduler(DeadlineSnapshotService snapshots,
        DeadlineCandidateService candidates, PushDeliveryService delivery, Clock clock) {
        this.snapshots = snapshots;
        this.candidates = candidates;
        this.delivery = delivery;
        this.clock = clock;
    }

    @Scheduled(cron = "0 0 9 * * *", zone = TimeZones.KST_ID)
    public void sendDeadlines() {
        ZonedDateTime now = ZonedDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        if (!now.toLocalTime().isBefore(SEND_TIME) && now.toLocalTime().isBefore(SEND_TIME.plusMinutes(1))) {
            snapshots.capture(today);
        }
        for (var notification : snapshots.find(today)) {
            try {
                if (candidates.isEligible(notification)) {
                    delivery.enqueue(withMessage(notification, today));
                }
            } catch (RuntimeException exception) {
                log.error("Deadline notification candidate failed: {}", exception.getClass().getSimpleName());
            }
        }
    }

    /** 지금 일정과 공고 이름으로 문구를 붙인다. 만들 수 없으면 명단의 기본 문구를 그대로 쓴다. */
    private PushNotification withMessage(PushNotification notification, LocalDate today) {
        return candidates.findMessage(notification, today)
            .map(message -> new PushNotification(notification.memberId(), notification.deduplicationKey(),
                notification.type(), message.title(), message.body(), notification.applicationId(),
                notification.noticeId()))
            .orElse(notification);
    }
}
