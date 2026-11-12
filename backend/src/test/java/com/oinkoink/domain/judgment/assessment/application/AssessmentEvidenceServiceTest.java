package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.assessment.application.AssessmentRecordLookup.FoundAssessment;
import com.oinkoink.domain.judgment.assessment.domain.AssessmentRecord;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.PointItem;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Points;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Rank;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceService;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.domain.notice.document.application.exception.EvidenceSubjectNotFoundException;
import com.oinkoink.domain.notice.document.application.exception.InvalidEvidenceSubjectException;

/**
 * A7(-301): 판정 기록의 신청 구분에서 대상 종류별로 근거 조항 id를 고른다. 조항 조립은 가짜다.
 */
class AssessmentEvidenceServiceTest {

    private static final String ID = "7:AT-1";
    private static final long VERSION_ID = 30L;

    private final AssessmentRecordLookup lookup = mock(AssessmentRecordLookup.class);
    private final NoticeEvidenceService noticeEvidenceService = mock(NoticeEvidenceService.class);
    private final AssessmentEvidenceService service = new AssessmentEvidenceService(lookup, noticeEvidenceService);
    private final EvidencesResponse empty = new EvidencesResponse(null, false, List.of());

    @BeforeEach
    void setUp() {
        AssessmentRecord record = mock(AssessmentRecord.class);
        when(record.getNoticeVersionId()).thenReturn(VERSION_ID);
        Track track = new Track("AT-1", null, "ELIGIBLE", null, null, List.of(), List.of(), List.of(),
            List.of(condition("R-income", "APPLY", "C-1", "C-2"), condition("R-keep", "CONTRACT", "C-3")),
            List.of(), new Rank("RANKED", 1, List.of("R-income"), List.of("C-9")),
            new Points(true, List.of(new PointItem("POINTS_SUBSCRIPTION", "납입 횟수", 3, 3, "SCORED",
                List.of("R-points-3", "R-points-2"), List.of(), List.of(), null, List.of("C-7"), List.of())),
                3, 9, false),
            null, List.of());
        FoundAssessment found = new FoundAssessment(AssessmentId.parse(ID).orElseThrow(), record, null, null,
            track);
        when(lookup.getAssessment(1L, ID)).thenReturn(found);
        when(noticeEvidenceService.createEvidences(eq(VERSION_ID), anyList())).thenReturn(empty);
    }

    @Test
    void picksClauseIdsBySubjectType() {
        service.getEvidences(1L, ID, "CONDITION", "R-income");
        verify(noticeEvidenceService).createEvidences(VERSION_ID, List.of("C-1", "C-2"));

        service.getEvidences(1L, ID, "POST_APPLY_CONDITION", "R-keep");
        verify(noticeEvidenceService).createEvidences(VERSION_ID, List.of("C-3"));

        service.getEvidences(1L, ID, "RANK", null);
        verify(noticeEvidenceService).createEvidences(VERSION_ID, List.of("C-9"));

        // 가점 항목은 A4 itemId(= 항목 코드)로 찾는다(-275)
        service.getEvidences(1L, ID, "POINTS_ITEM", "POINTS_SUBSCRIPTION");
        verify(noticeEvidenceService).createEvidences(VERSION_ID, List.of("C-7"));
    }

    @Test
    void wrongSubjectsAreRejected() {
        assertThatThrownBy(() -> service.getEvidences(1L, ID, "TRACK", "AT-1"))
            .isInstanceOf(InvalidEvidenceSubjectException.class);
        assertThatThrownBy(() -> service.getEvidences(1L, ID, "CONDITION", null))
            .isInstanceOf(InvalidEvidenceSubjectException.class);
        // 계약 단계 조건은 CONDITION으로 찾지 않는다
        assertThatThrownBy(() -> service.getEvidences(1L, ID, "CONDITION", "R-keep"))
            .isInstanceOf(EvidenceSubjectNotFoundException.class);
        assertThatThrownBy(() -> service.getEvidences(1L, ID, "POINTS_ITEM", "R-points-3"))
            .isInstanceOf(EvidenceSubjectNotFoundException.class);
        assertThat(service.getEvidences(1L, ID, "RANK", null)).isEqualTo(empty);
    }

    private static Condition condition(String ruleId, String stage, String... clauseIds) {
        return new Condition(ruleId, null, null, null, stage, null, true, "MET", List.of(), null, List.of(), null,
            List.of(clauseIds), List.of(), null, null);
    }
}
