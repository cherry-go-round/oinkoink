package com.oinkoink.domain.notice.document.infrastructure.config;

import java.time.Clock;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.oinkoink.domain.notice.document.application.FileUrlSigner;
import com.oinkoink.domain.notice.document.infrastructure.client.S3FileUrlSigner;

import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

/**
 * 공고 파일 서명 URL 설정(-301). 서명은 키로 계산만 하고 S3를 부르지 않아, 앱 시작 때 S3에 붙지 않는다.
 */
@Configuration
@EnableConfigurationProperties(NoticeFileProperties.class)
public class NoticeFileConfig {

    /**
     * 키는 SDK 기본 순서(환경 변수 {@code AWS_ACCESS_KEY_ID} 등)로 서명할 때 읽는다. 키가 없으면 서명이 실패하고
     * 서명기는 「서명할 수 없음」으로 답한다.
     */
    @Bean(destroyMethod = "close")
    public S3Presigner noticeFilePresigner(NoticeFileProperties properties) {
        return S3Presigner.builder()
            .region(Region.of(properties.region()))
            .credentialsProvider(DefaultCredentialsProvider.builder().build())
            .build();
    }

    @Bean
    public FileUrlSigner noticeFileUrlSigner(S3Presigner noticeFilePresigner, NoticeFileProperties properties,
        Clock clock) {
        return new S3FileUrlSigner(noticeFilePresigner, properties.s3Bucket(), properties.signedUrlTtl(), clock);
    }
}
