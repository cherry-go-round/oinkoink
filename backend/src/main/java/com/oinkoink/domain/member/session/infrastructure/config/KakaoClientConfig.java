package com.oinkoink.domain.member.session.infrastructure.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.oinkoink.domain.member.session.infrastructure.client.KakaoAuthClient;

/**
 * 카카오 인증 클라이언트를 등록한다.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(KakaoProperties.class)
public class KakaoClientConfig {

    @Bean
    KakaoAuthClient kakaoAuthClient(KakaoProperties properties) {
        return new KakaoAuthClient(properties);
    }
}
