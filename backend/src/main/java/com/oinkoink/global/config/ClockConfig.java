package com.oinkoink.global.config;

import java.time.Clock;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.oinkoink.global.util.TimeZones;

/**
 * 애플리케이션 전체가 쓰는 시계를 등록한다.
 */
@Configuration(proxyBeanMethods = false)
public class ClockConfig {

    /**
     * 오늘·마감일·접수 상태·일정·판정일(-270 D27)을 서버 시간대와 상관없이 KST로 판단하도록 시계를 고정한다.
     * 판정일과 판정 기록의 판정 시각·당일 재사용 확인(-236)도 이 시계를 함께 쓴다.
     */
    @Bean
    Clock clock() {
        return Clock.system(TimeZones.KST);
    }

}
