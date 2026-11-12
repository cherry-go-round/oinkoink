package com.oinkoink.domain.member.savedplace.infrastructure.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.oinkoink.domain.member.savedplace.infrastructure.client.KakaoLocalClient;

/**
 * 카카오 로컬 키워드 검색 클라이언트를 등록한다(-627).
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(KakaoLocalProperties.class)
public class KakaoLocalClientConfig {

    @Bean
    KakaoLocalClient kakaoLocalClient(KakaoLocalProperties properties) {
        return new KakaoLocalClient(properties);
    }
}
