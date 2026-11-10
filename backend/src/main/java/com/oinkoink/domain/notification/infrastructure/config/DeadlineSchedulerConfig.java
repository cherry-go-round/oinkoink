package com.oinkoink.domain.notification.infrastructure.config;

import java.time.Clock;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

import com.oinkoink.domain.notification.application.DeadlineCandidateService;
import com.oinkoink.domain.notification.application.DeadlineNotificationScheduler;
import com.oinkoink.domain.notification.application.DeadlineSnapshotService;
import com.oinkoink.domain.notification.application.PushDeliveryService;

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
