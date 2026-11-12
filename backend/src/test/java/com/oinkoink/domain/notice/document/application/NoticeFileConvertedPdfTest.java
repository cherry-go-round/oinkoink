package com.oinkoink.domain.notice.document.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.OffsetDateTime;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.document.application.FileUrlSigner.SignedUrl;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.NoticeFile;
import com.oinkoink.domain.notice.document.application.dto.response.FileAccessResponse;
import com.oinkoink.domain.notice.document.application.exception.NoticeFileNotFoundException;

/**
 * HWP·HWPX를 바꾼 보기용 PDF(-523): 문서 id는 PDF를, {@code -original}은 원본을 서명한다.
 */
class NoticeFileConvertedPdfTest {

    private static final NoticeFile CONVERTED = new NoticeFile("DOC-q", "QNA", "HWPX", null, "QnA.hwpx",
        "raw/q.hwpx", "converted/q.pdf", "https://x/q");
    private static final NoticeFile PLAIN = new NoticeFile("DOC-f", "FORM", "HWP", null, "양식.hwp",
        "raw/f.hwp", null, "https://x/f");

    private final NoticeEvidenceQueryRepository evidenceQuery = mock(NoticeEvidenceQueryRepository.class);
    private final NoticeFileService service = new NoticeFileService(mock(NoticeQueryRepository.class),
        evidenceQuery, objectKey -> Optional.of(new SignedUrl("https://s3/" + objectKey,
            OffsetDateTime.parse("2026-11-08T21:00:00+09:00"))));

    @Test
    void documentIdOpensConvertedPdfAndOriginalIdDownloadsTheSource() {
        when(evidenceQuery.findFile("DOC-q")).thenReturn(Optional.of(CONVERTED));

        FileAccessResponse viewer = service.getFileAccess("DOC-q");
        FileAccessResponse original = service.getFileAccess("DOC-q-original");

        assertThat(viewer.openAction()).isEqualTo("PDF_VIEWER");
        assertThat(viewer.url()).isEqualTo("https://s3/converted/q.pdf");
        assertThat(original.fileId()).isEqualTo("DOC-q-original");
        assertThat(original.openAction()).isEqualTo("DOWNLOAD");
        assertThat(original.url()).isEqualTo("https://s3/raw/q.hwpx");
    }

    @Test
    void notConvertedFileStaysDownloadAndHasNoOriginalId() {
        when(evidenceQuery.findFile(anyString())).thenReturn(Optional.empty());
        when(evidenceQuery.findFile("DOC-f")).thenReturn(Optional.of(PLAIN));

        FileAccessResponse access = service.getFileAccess("DOC-f");

        assertThat(access.openAction()).isEqualTo("DOWNLOAD");
        assertThat(access.url()).isEqualTo("https://s3/raw/f.hwp");
        assertThatThrownBy(() -> service.getFileAccess("DOC-f-original"))
            .isInstanceOf(NoticeFileNotFoundException.class);
    }
}
