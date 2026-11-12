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

/** 공개 차수의 evidence_link는 테스트에서 추가할 수 없어 조회 계약을 대역으로 본다. 실제 DB 경로는 377 통합 테스트가 본다. */
class NoticeEvidenceDuplicateRestrictionTest {
    private static final String SUBJECT = "DUPLICATE_RESTRICTION";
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
        when(notices.findCurrentVersion("N-OLD")).thenReturn(Optional.of(version));
    }

    @Test
    @DisplayName("제한 조항의 근거는 AI가 저장한 evidence_link에서 읽는다")
    void readsLinkedClausesOfRestriction() {
        when(evidences.findOwnerClauseIds(VERSION_ID, REVISION, "duplicate_restriction", "DUP-1"))
            .thenReturn(List.of("C-1", "C-2"));

        service.getNoticeEvidences("N-OLD", SUBJECT, "DUP-1");

        verify(evidences).findClauses(VERSION_ID, List.of("C-1", "C-2"));
    }

    @Test
    @DisplayName("지금 공고 버전에 없는 제한 조항은 대상 없음이다")
    void unknownRestrictionIsNotFound() {
        when(evidences.findOwnerClauseIds(VERSION_ID, REVISION, "duplicate_restriction", "DUP-NONE"))
            .thenReturn(List.of());

        assertThatThrownBy(() -> service.getNoticeEvidences("N-OLD", SUBJECT, "DUP-NONE"))
            .isInstanceOf(EvidenceSubjectNotFoundException.class);
    }
}
