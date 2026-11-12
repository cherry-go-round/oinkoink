package com.oinkoink.domain.notice.document.application;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.document.application.exception.EvidenceSubjectNotFoundException;

/** 서류 요건 근거(-334). evidence_link 조회 계약을 대역으로 본다. 실제 SQL은 다른 대상과 같은 findOwnerClauseIds다. */
class NoticeEvidenceDocumentRequirementTest {
    private static final String SUBJECT = "DOCUMENT_REQUIREMENT";
    private static final long VERSION_ID = 10;
    private static final int REVISION = 2;

    private final NoticeQueryRepository notices = mock(NoticeQueryRepository.class);
    private final NoticeEvidenceQueryRepository evidences = mock(NoticeEvidenceQueryRepository.class);
    private final NoticeEvidenceService service =
        new NoticeEvidenceService(notices, mock(NoticeTrackQueryRepository.class), evidences);

    @BeforeEach
    void currentVersion() {
        var version = mock(NoticeVersion.class);
        when(version.noticeVersionId()).thenReturn(VERSION_ID);
        when(version.ruleRevision()).thenReturn(REVISION);
        when(notices.findCurrentVersion("N-M08")).thenReturn(Optional.of(version));
    }

    @Test
    @DisplayName("서류 요건의 근거는 AI가 doc_requirement로 저장한 evidence_link에서 읽는다")
    void readsLinkedClausesOfDocumentRequirement() {
        when(evidences.findOwnerClauseIds(VERSION_ID, REVISION, "doc_requirement", "DR-M08-01"))
            .thenReturn(List.of("C-M08-12"));

        service.getNoticeEvidences("N-M08", SUBJECT, "DR-M08-01");

        verify(evidences).findClauses(VERSION_ID, List.of("C-M08-12"));
    }

    @Test
    @DisplayName("지금 공고 버전에 근거가 없는 서류 요건은 대상 없음이다")
    void documentRequirementWithoutClausesIsNotFound() {
        when(evidences.findOwnerClauseIds(VERSION_ID, REVISION, "doc_requirement", "DR-NONE"))
            .thenReturn(List.of());

        assertThatThrownBy(() -> service.getNoticeEvidences("N-M08", SUBJECT, "DR-NONE"))
            .isInstanceOf(EvidenceSubjectNotFoundException.class);
    }
}
