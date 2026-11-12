package com.oinkoink.domain.notice.detail.application;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;

/** 정정 공고 여부: 이전 버전이 있거나 AI가 정정 글로 표시했다(S15P31A303-368). */
class NoticeVersionCorrectedTest {

    private static NoticeVersion version(int versionNo, boolean revision) {
        return new NoticeVersion(1L, "N-1", "https://example.test", 10L, "NV-1", versionNo, null, 0,
            "COMPLETE", "ACTIVE", "COMPLETE", "UNIT", revision);
    }

    @Test
    void laterVersionIsCorrected() {
        assertThat(version(2, false).corrected()).isTrue();
    }

    @Test
    void firstVersionMarkedAsRevisionIsCorrected() {
        assertThat(version(1, true).corrected()).isTrue();
    }

    @Test
    void plainFirstVersionIsNotCorrected() {
        assertThat(version(1, false).corrected()).isFalse();
        NoticeVersion legacy = new NoticeVersion(1L, "N-1", "https://example.test", 10L, "NV-1", 1, null, 0,
            "COMPLETE", "ACTIVE", "COMPLETE", "UNIT");
        assertThat(legacy.revision()).isFalse();
    }
}
