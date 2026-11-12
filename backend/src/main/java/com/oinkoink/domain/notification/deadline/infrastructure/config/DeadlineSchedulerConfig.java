package com.oinkoink.domain.notification.deadline.infrastructure.config;

import java.time.Clock;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

import com.oinkoink.domain.notification.deadline.application.DeadlineCandidateService;
import com.oinkoink.domain.notification.deadline.application.DeadlineNotificationScheduler;
import com.oinkoink.domain.notification.deadline.application.DeadlineSnapshotService;
import com.oinkoink.domain.notification.delivery.application.PushDeliveryService;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(prefix = "oinkoink.deadline-notification", name = "enabled", havingValue = "true")
@EnableScheduling
public class DeadlineSchedulerConfig {
    @Bean
    DeadlineNotificationScheduler deadlineNotificationScheduler(DeadlineSnapshotService snapshots,
        DeadlineCandidateService candidates, PushDeliveryService delivery, Clock clock) {
        return new DeadlineNotificationScheduler(snapshots, candidates, delivery, clock);
    }
}
