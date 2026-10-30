package com.oinkoink.domain.judgment.infrastructure.config;

import java.time.Clock;
import java.time.ZoneId;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.oinkoink.domain.judgment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentRequestFactory;

/**
 * 판정 API 클라이언트와 요청 조립기를 등록한다.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(JudgmentClientProperties.class)
public class JudgmentClientConfig {

    // 판정일(judge_date)은 서울 날짜로 정한다(-270 D27). 서버 시간대와 상관없게 시계를 고정한다
    private static final ZoneId JUDGE_ZONE = ZoneId.of("Asia/Seoul");

    @Bean
    JudgmentClient judgmentClient(JudgmentClientProperties properties) {
        return new JudgmentClient(properties);
    }

    /**
     * 판정일과 판정 기록의 판정 시각·당일 재사용 확인(-236)이 같은 시계를 쓴다.
     */
    @Bean
    Clock judgmentClock() {
        return Clock.system(JUDGE_ZONE);
    }

    @Bean
    JudgmentRequestFactory judgmentRequestFactory(Clock judgmentClock) {
        return new JudgmentRequestFactory(judgmentClock);
    }

}
