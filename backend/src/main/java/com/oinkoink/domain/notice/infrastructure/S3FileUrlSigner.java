package com.oinkoink.domain.notice.infrastructure;

import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.oinkoink.domain.notice.application.FileUrlSigner;

import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

/**
 * S3 GET 서명 URL(-301). backend 키는 버킷 읽기만 된다(infra/s3/README.md).
 */
public class S3FileUrlSigner implements FileUrlSigner {

    private static final Logger log = LoggerFactory.getLogger(S3FileUrlSigner.class);
    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    private final S3Presigner presigner;
    private final String bucket;
    private final Duration ttl;
    private final Clock clock;

    /**
     * @param bucket 비면 서명하지 않는다
     */
    public S3FileUrlSigner(S3Presigner presigner, String bucket, Duration ttl, Clock clock) {
        this.presigner = presigner;
        this.bucket = bucket;
        this.ttl = ttl;
        this.clock = clock;
    }

    /**
     * 버킷 설정이 없거나 키를 읽지 못하면 비어 있다. 키 값은 로그에 남기지 않는다.
     */
    @Override
    public Optional<SignedUrl> sign(String objectKey) {
        if (bucket.isBlank()) {
            return Optional.empty();
        }
        OffsetDateTime signedAt = OffsetDateTime.now(clock.withZone(SEOUL));
        try {
            String url = presigner.presignGetObject(request -> request
                    .signatureDuration(ttl)
                    .getObjectRequest(get -> get.bucket(bucket).key(objectKey)))
                .url()
                .toString();
            return Optional.of(new SignedUrl(url, signedAt.plus(ttl)));
        } catch (SdkException exception) {
            log.warn("공고 파일 서명 URL을 만들지 못했다: {}", exception.getClass().getSimpleName());
            return Optional.empty();
        }
    }
}
