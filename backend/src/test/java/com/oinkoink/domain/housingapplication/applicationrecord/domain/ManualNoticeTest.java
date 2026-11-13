package com.oinkoink.domain.housingapplication.applicationrecord.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

/** 직접 입력 공고(B11·B13)의 정리·검사. */
class ManualNoticeTest {

    @Test
    void valuesAreStrippedAndBlankOptionalValuesBecomeNull() {
        ManualNotice notice = ManualNotice.of("  행복주택 공고 ", "  ", " ");

        assertThat(notice).isEqualTo(new ManualNotice("행복주택 공고", null, null));
    }

    @Test
    void agencyAndUrlAreKeptStripped() {
        ManualNotice notice = ManualNotice.of("공고", " SH ", " https://www.i-sh.co.kr/notice ");

        assertThat(notice.agency()).isEqualTo("SH");
        assertThat(notice.url()).isEqualTo("https://www.i-sh.co.kr/notice");
    }

    @Test
    void blankNameIsRejected() {
        assertThatThrownBy(() -> ManualNotice.of("   ", null, null))
            .isInstanceOf(InvalidApplicationRecordException.class);
    }

    @Test
    void onlyHttpAndHttpsUrlsWithAHostAreAccepted() {
        // HTTP 주소도 수동 공고로 저장할 수 있는지 확인하며 실제 접속은 하지 않는다.
        //noinspection HttpUrlsUsage
        assertThat(ManualNotice.of("공고", null, "http://example.com").url()).isEqualTo("http://example.com");
        assertThat(ManualNotice.of("공고", null, "HTTPS://example.com/a").url()).isEqualTo("HTTPS://example.com/a");

        assertThatThrownBy(() -> ManualNotice.of("공고", null, "ftp://example.com"))
            .isInstanceOf(InvalidApplicationRecordException.class);
        assertThatThrownBy(() -> ManualNotice.of("공고", null, "example.com"))
            .isInstanceOf(InvalidApplicationRecordException.class);
        assertThatThrownBy(() -> ManualNotice.of("공고", null, "https:///path"))
            .isInstanceOf(InvalidApplicationRecordException.class);
        assertThatThrownBy(() -> ManualNotice.of("공고", null, "https://exa mple.com"))
            .isInstanceOf(InvalidApplicationRecordException.class);
    }
}
