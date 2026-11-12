package com.oinkoink.domain.notice.document.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.document.application.FileUrlSigner.SignedUrl;
import com.oinkoink.support.TestClocks;

import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

/**
 * S3 서명 URL(A9 -301). 서명은 키로 계산만 해 네트워크 없이 확인한다. 키는 가짜다.
 */
class S3FileUrlSignerTest {

    private static final Clock CLOCK = TestClocks.fixedAt(Instant.parse("2026-11-03T01:00:00Z"));

    private final S3Presigner presigner = S3Presigner.builder()
        .region(Region.AP_NORTHEAST_2)
        .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("AKIATEST", "secret")))
        .build();

    @AfterEach
    void close() {
        presigner.close();
    }

    @Test
    void signsGetUrlForTheKeyWithExpiry() {
        S3FileUrlSigner signer = new S3FileUrlSigner(presigner, "test-bucket", Duration.ofMinutes(5), CLOCK);

        SignedUrl signed = signer.sign("raw/abc.pdf").orElseThrow();

        assertThat(signed.url()).contains("test-bucket").contains("raw/abc.pdf").contains("X-Amz-Expires=300")
            .contains("X-Amz-Signature=");
        assertThat(signed.expiresAt()).isEqualTo(OffsetDateTime.parse("2026-11-03T10:05:00+09:00"));
    }

    @Test
    void blankBucketMeansNoSigning() {
        assertThat(new S3FileUrlSigner(presigner, "", Duration.ofMinutes(5), CLOCK).sign("raw/abc.pdf")).isEmpty();
    }
}
