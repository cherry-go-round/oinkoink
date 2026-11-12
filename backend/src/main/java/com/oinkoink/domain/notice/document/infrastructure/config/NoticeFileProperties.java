package com.oinkoink.domain.notice.document.infrastructure.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 공고 파일 저장소 설정({@code oinkoink.files.*}, -301). 접근 키는 여기에 두지 않고 SDK가 {@code AWS_*} 환경 변수에서 읽는다.
 *
 * @param s3Bucket 공고 파일 버킷. 비면 서명하지 않는다(로컬·테스트)
 * @param region 버킷 리전
 * @param signedUrlTtl 서명 URL 만료까지의 시간
 */
@ConfigurationProperties("oinkoink.files")
public record NoticeFileProperties(String s3Bucket, String region, Duration signedUrlTtl) {
}
