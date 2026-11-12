package com.oinkoink.domain.notice.document.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.detail.domain.ConversionDirection;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse.Item;
import com.oinkoink.domain.notice.document.application.dto.response.FileAccessResponse;
import com.oinkoink.domain.notice.document.application.dto.response.NoticeFilesResponse;
import com.oinkoink.domain.notice.document.application.dto.response.NoticeFilesResponse.FileItem;
import com.oinkoink.domain.notice.document.application.exception.EvidenceSubjectNotFoundException;
import com.oinkoink.domain.notice.document.application.exception.InvalidEvidenceSubjectException;
import com.oinkoink.domain.notice.document.application.exception.NoticeFileNotFoundException;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 공고 첨부 목록(A10)·공고 근거(A8)·근거 조립(A7 공용)을 샘플 추출 JSON의 실제 적재 결과로 본다(-301).
 * 샘플 조항은 모두 PDF 블록이다. 표 행·엑셀 행 위치는 {@code NoticeEvidenceLocationTest}가 본다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class NoticeEvidenceServiceTest {

    private static final String JEJU = "N-M08";
    private static final String YOUTH = "AT-M08-youth-general";

    @Autowired
    private NoticeEvidenceService evidenceService;

    @Autowired
    private NoticeFileService fileService;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private NoticeQueryRepository noticeQuery;

    @Test
    void conversionRulesReadSupportingJsonAndLinkCurrentNoticeEvidence() {
        var version = noticeQuery.findCurrentVersion(JEJU).orElseThrow();
        var rules = noticeQuery.findConversionRules(version.noticeVersionId(),
            java.util.Objects.requireNonNull(version.ruleRevision()));
        assertThat(rules).hasSize(1);
        var rule = rules.getFirst();
        assertThat(rule.direction()).isEqualTo(ConversionDirection.DEPOSIT_INCREASE);
        assertThat(rule.target().kind().name()).isEqualTo("NOTICE");
        assertThat(rule.target().ref()).isEqualTo("NV-M08-1");
        assertThat(rule.annualRate()).isEqualByComparingTo("0.06");
        assertThat(rule.rounding().source()).isEqualTo("FLOOR_WON");
        assertThat(rule.restricted()).isFalse();
        assertThat(rule.limit()).isNotNull();
        assertThat(java.util.Objects.requireNonNull(rule.limit()).numericValue()).isEqualByComparingTo("0.6");
        assertThat(evidenceService.getNoticeEvidences(JEJU, "CONVERSION_RULE", "CV-M08-deposit-up").items())
            .extracting(Item::evidenceId).containsExactly("C-b40127b8-0020");
        assertThatThrownBy(() -> evidenceService.getNoticeEvidences("N-SH428", "CONVERSION_RULE", "CV-M08-deposit-up"))
            .isInstanceOf(EvidenceSubjectNotFoundException.class);
    }

    @Test
    void filesKeepAttachmentOrderAndOpenAction() {
        NoticeFilesResponse files = fileService.getFiles(JEJU);

        assertThat(files.noticeDate()).isEqualTo(LocalDate.of(2026, 10, 2));
        assertThat(files.files()).extracting(FileItem::fileId)
            .containsExactly("DOC-b40127b8ea0f0d07", "DOC-52279bd57fac9b00");
        FileItem notice = files.files().getFirst();
        assertThat(notice.kind()).isEqualTo("NOTICE");
        assertThat(notice.categoryLabel()).isEqualTo("공고문(PDF)");
        assertThat(notice.fileName()).endsWith(".pdf");
        assertThat(notice.openAction()).isEqualTo("PDF_VIEWER");
        assertThat(notice.originalFile()).isNull();
        // Q&A는 HWPX라 내려받기
        assertThat(files.files().getLast().openAction()).isEqualTo("DOWNLOAD");
        assertThatThrownBy(() -> fileService.getFiles("N-NONE")).isInstanceOf(NoticeDetailNotFoundException.class);
    }

    @Test
    void convertedHwpxOpensInViewerAndKeepsOriginalForDownload() {
        jdbcClient.sql("""
                update housing.notice_document
                set payload_json = payload_json || '{"converted_s3_key": "converted/q.pdf"}'::jsonb
                where source_document_id = 'DOC-52279bd57fac9b00'
                """).update();

        FileItem qna = fileService.getFiles(JEJU).files().getLast();
        FileAccessResponse original = fileService.getFileAccess("DOC-52279bd57fac9b00-original");

        assertThat(qna.fileId()).isEqualTo("DOC-52279bd57fac9b00");
        assertThat(qna.format()).isEqualTo("PDF");
        assertThat(qna.openAction()).isEqualTo("PDF_VIEWER");
        assertThat(qna.originalFile()).isNotNull();
        assertThat(java.util.Objects.requireNonNull(qna.originalFile()).fileId())
            .isEqualTo("DOC-52279bd57fac9b00-original");
        assertThat(java.util.Objects.requireNonNull(qna.originalFile()).format()).isEqualTo("HWPX");
        assertThat(java.util.Objects.requireNonNull(qna.originalFile()).openAction()).isEqualTo("DOWNLOAD");
        assertThat(original.openAction()).isEqualTo("DOWNLOAD");
        assertThat(original.unavailableReason()).isEqualTo("SIGNING_UNAVAILABLE");
    }

    @Test
    void fileAccessWithoutSigningSettingsFallsBackToSourceUrl() {
        // 테스트에는 S3 버킷 설정이 없다
        FileAccessResponse access = fileService.getFileAccess("DOC-b40127b8ea0f0d07");

        assertThat(access.available()).isFalse();
        assertThat(access.unavailableReason()).isEqualTo("SIGNING_UNAVAILABLE");
        assertThat(access.url()).isNull();
        assertThat(access.sourceUrl()).contains("panId=2015122300020842");
        assertThatThrownBy(() -> fileService.getFileAccess("DOC-none")).isInstanceOf(NoticeFileNotFoundException.class);
    }

    @Test
    void noticeEvidencesForTrackSelectionMethodAndRentCondition() {
        EvidencesResponse track = evidenceService.getNoticeEvidences(JEJU, "TRACK", YOUTH);
        Item first = track.items().getFirst();

        assertThat(track.isPreviousNotice()).isFalse();
        assertThat(track.noticeDate()).isEqualTo(LocalDate.of(2026, 10, 2));
        assertThat(first.evidenceId()).isEqualTo("C-b40127b8-0025");
        assertThat(first.role()).isEqualTo("BODY");
        assertThat(first.document().fileId()).isEqualTo("DOC-b40127b8ea0f0d07");
        // 인쇄 쪽 번호가 없어 page_index 2 + 1
        assertThat(first.pageLabel()).isEqualTo("3");
        assertThat(first.sectionLabel()).isEqualTo("■ 입주자격");
        assertThat(first.quote()).startsWith("• 공고일 현재 무주택자인 미혼 청년");
        assertThat(first.location().precision()).isEqualTo("COORDS");
        assertThat(first.location().pageIndex()).isEqualTo(2);
        assertThat(first.location().highlights()).containsExactly(List.of(0.0726, 0.1452, 0.7419, 0.1633));
        assertThat(first.openAction()).isEqualTo("PDF_VIEWER");

        assertThat(evidenceService.getNoticeEvidences(JEJU, "SELECTION_METHOD", YOUTH).items())
            .extracting(Item::evidenceId)
            .containsExactly("C-b40127b8-0032", "C-b40127b8-0039", "C-b40127b8-0040");
        assertThat(evidenceService.getNoticeEvidences(JEJU, "RENT_CONDITION", "RC-M08-rank1").items()).hasSize(1);
    }

    @Test
    void wrongSubjectsAreRejected() {
        assertThatThrownBy(() -> evidenceService.getNoticeEvidences(JEJU, "CONDITION", YOUTH))
            .isInstanceOf(InvalidEvidenceSubjectException.class);
        assertThatThrownBy(() -> evidenceService.getNoticeEvidences(JEJU, "TRACK", null))
            .isInstanceOf(InvalidEvidenceSubjectException.class);
        assertThatThrownBy(() -> evidenceService.getNoticeEvidences(JEJU, "TRACK", "AT-NONE"))
            .isInstanceOf(EvidenceSubjectNotFoundException.class);
        assertThatThrownBy(() -> evidenceService.getNoticeEvidences(JEJU, "SELECTION_METHOD", "AT-NONE"))
            .isInstanceOf(EvidenceSubjectNotFoundException.class);
        assertThatThrownBy(() -> evidenceService.getNoticeEvidences("N-NONE", "TRACK", YOUTH))
            .isInstanceOf(NoticeDetailNotFoundException.class);
    }

    @Test
    void createEvidencesSortsByPageOnceAndSkipsUnknownIds() {
        long versionId = jdbcClient.sql("""
                select notice_version_id from housing.notice_version where source_notice_version_id = 'NV-M08-1'
                """)
            .query(Long.class)
            .single();

        EvidencesResponse response = evidenceService.createEvidences(versionId,
            List.of("C-b40127b8-0040", "C-none", "C-b40127b8-0025", "C-b40127b8-0040"));

        assertThat(response.isPreviousNotice()).isFalse();
        assertThat(response.items()).extracting(Item::evidenceId)
            .containsExactly("C-b40127b8-0025", "C-b40127b8-0040");
    }
}
