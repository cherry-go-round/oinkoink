package com.oinkoink.domain.judgment.assessment.infrastructure.config;

import java.time.Clock;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentRequestFactory;

/**
 * 판정 API 클라이언트와 요청 조립기를 등록한다.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(JudgmentClientProperties.class)
public class JudgmentClientConfig {

    @Bean
    JudgmentClient judgmentClient(JudgmentClientProperties properties) {
        return new JudgmentClient(properties);
    }

    @Bean
    JudgmentRequestFactory judgmentRequestFactory(Clock clock,
        @Value("${oinkoink.judgment.send-fact-history}") boolean sendFactHistory) {
        return new JudgmentRequestFactory(clock, sendFactHistory);
    }

}
