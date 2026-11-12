package com.oinkoink.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.time.Clock;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import com.oinkoink.domain.notice.batch.application.NoticeBatchScheduler;
import com.oinkoink.domain.notice.batch.infrastructure.config.NoticeBatchSchedulerConfig;
import com.oinkoink.domain.notification.deadline.application.DeadlineCandidateService;
import com.oinkoink.domain.notification.deadline.application.DeadlineNotificationScheduler;
import com.oinkoink.domain.notification.deadline.application.DeadlineSnapshotService;
import com.oinkoink.domain.notification.deadline.infrastructure.config.DeadlineSchedulerConfig;
import com.oinkoink.domain.notification.delivery.application.PushDeliveryService;

class DeadlineSchedulerConfigTest {
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
        .withInitializer(new ConfigDataApplicationContextInitializer())
        .withUserConfiguration(DeadlineSchedulerConfig.class, NoticeBatchSchedulerConfig.class)
        .withBean(Clock.class, Clock::systemUTC)
        .withBean(DeadlineCandidateService.class, () -> mock(DeadlineCandidateService.class))
        .withBean(DeadlineSnapshotService.class, () -> mock(DeadlineSnapshotService.class))
        .withBean(PushDeliveryService.class, () -> mock(PushDeliveryService.class));

    @Test
    void switchesAreIndependent() {
        runner.withPropertyValues("oinkoink.deadline-notification.enabled=true", "oinkoink.notice-batch.enabled=false")
            .run(context -> {
                assertThat(context).hasNotFailed();
                assertThat(context).hasSingleBean(DeadlineNotificationScheduler.class);
                assertThat(context).doesNotHaveBean(NoticeBatchScheduler.class);
            });
        runner.withPropertyValues("oinkoink.deadline-notification.enabled=false", "oinkoink.notice-batch.enabled=true")
            .run(context -> {
                assertThat(context).hasNotFailed();
                assertThat(context).doesNotHaveBean(DeadlineNotificationScheduler.class);
                assertThat(context).hasSingleBean(NoticeBatchScheduler.class);
            });
    }
}
