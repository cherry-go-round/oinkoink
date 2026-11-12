package com.oinkoink.domain.notice.batch.infrastructure.config;

import java.time.Clock;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

import com.oinkoink.domain.notice.batch.application.NoticeBatchScheduler;
import com.oinkoink.domain.notice.batch.infrastructure.client.NoticeBatchClient;

/**
 * 공고 수집 배치 스케줄러를 등록한다. 켜는 순간 GMS·Upstage 크레딧을 쓰므로 명시적으로 켰을 때만 뜬다.
 */
@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(prefix = "oinkoink.notice-batch", name = "enabled", havingValue = "true")
@EnableScheduling
@EnableConfigurationProperties(NoticeBatchProperties.class)
public class NoticeBatchSchedulerConfig {

    @Bean
    NoticeBatchClient noticeBatchClient(NoticeBatchProperties properties) {
        return new NoticeBatchClient(properties);
    }

    @Bean
    NoticeBatchScheduler noticeBatchScheduler(NoticeBatchClient noticeBatchClient, Clock clock) {
        return new NoticeBatchScheduler(noticeBatchClient, clock);
    }

}
