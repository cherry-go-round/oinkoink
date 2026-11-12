package com.oinkoink.domain.notice.batch.infrastructure.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor;

import com.oinkoink.domain.notice.batch.application.NoticeBatchScheduler;
import com.oinkoink.domain.notice.batch.infrastructure.client.NoticeBatchClient;
import com.oinkoink.global.config.ClockConfig;

/**
 * 실제 application.yml 기본값으로 스케줄러가 꺼져 있는지, 켰을 때 등록되는지 본다.
 */
class NoticeBatchSchedulerConfigTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
        .withInitializer(new ConfigDataApplicationContextInitializer())
        .withUserConfiguration(NoticeBatchSchedulerConfig.class, ClockConfig.class);

    @Test
    void isOffByDefault() {
        runner.run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context).doesNotHaveBean(NoticeBatchScheduler.class);
            assertThat(context).doesNotHaveBean(NoticeBatchClient.class);
            assertThat(context).doesNotHaveBean(ScheduledAnnotationBeanPostProcessor.class);
        });
    }

    @Test
    void registersSchedulerWhenEnabled() {
        runner.withPropertyValues("oinkoink.notice-batch.enabled=true").run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context).hasSingleBean(NoticeBatchScheduler.class);
            assertThat(context).hasSingleBean(ScheduledAnnotationBeanPostProcessor.class);
            assertThat(context.getEnvironment().getProperty("oinkoink.notice-batch.cron"))
                .isEqualTo("0 0 5 * * *");
            NoticeBatchProperties properties = context.getBean(NoticeBatchProperties.class);
            assertThat(properties.maxAttempts()).isEqualTo(3);
            assertThat(properties.retryDelay()).isEqualTo(Duration.ofSeconds(5));
        });
    }

}
