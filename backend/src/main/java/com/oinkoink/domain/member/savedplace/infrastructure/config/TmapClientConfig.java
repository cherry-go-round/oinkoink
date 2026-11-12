package com.oinkoink.domain.member.savedplace.infrastructure.config;

import java.time.Clock;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.oinkoink.domain.member.savedplace.infrastructure.client.TmapTransitClient;

/**
 * TMAP 대중교통 경로 클라이언트를 등록한다(-508).
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(TmapProperties.class)
public class TmapClientConfig {

    @Bean
    TmapTransitClient tmapTransitClient(TmapProperties properties, Clock clock) {
        return new TmapTransitClient(properties, clock);
    }
}
