package com.oinkoink.domain.housingapplication.applicationrecord.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.MultipleApplicationGuidanceService;
import com.oinkoink.domain.judgment.assessment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Freshness;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.assessment.application.dto.response.TrackResult;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.ScheduleItem;
import com.oinkoink.support.TestClocks;

class ActiveApplicationServiceTest {
    @Test
    void selectsRankOnlyForRecordedTrack() {
        var cards = mock(ApplicationRecordQueryRepository.class);
        var notices = mock(NoticeQueryRepository.class);
        var assessments = mock(NoticeAssessmentService.class);
        var warnings = mock(MultipleApplicationGuidanceService.class);
        when(cards.findActiveSummaries(7)).thenReturn(List.of(
            new RecordSummary(1, "n", "LH", "공고", "SUBMITTED", "YOUTH", "GENERAL", "mine")));
        var details = new TrackResult("NOTICE", null, List.of(), null);
        var other = new AssessmentTrack("other", "YOUTH", "GENERAL", "MATCH", "ELIGIBLE",
            new AssessmentTrack.TrackRank("RANKED", 1), null, 0, 0, false, null, details);
        var mine = new AssessmentTrack("mine", "YOUTH", "GENERAL", "MATCH", "ELIGIBLE",
            new AssessmentTrack.TrackRank("RANKED", 2), null, 0, 0, true, null, details);
        when(assessments.getAssessment(7, "n")).thenReturn(new AssessmentResponse(
            JudgmentStatus.JUDGED, Freshness.CURRENT, null, null, null, List.of(other, mine)));
        var service = new ActiveApplicationService(cards, new LinkedNoticeService(notices),
            new RecordAssessmentService(assessments), warnings, TestClocks.DEFAULT);

        var assessment = service.findApplications(7).items().getFirst().assessment();
        assertThat(assessment).isNotNull();
        assertThat(assessment.assessmentState()).isEqualTo("JUDGED");
        assertThat(assessment.rank()).isNotNull();
        assertThat(assessment.rank().value()).isEqualTo(2);
    }

    @Test
    void keepsCardsWhenWarningFailsAndDoesNotExposePreviousAssessment() {
        var cards = mock(ApplicationRecordQueryRepository.class);
        var notices = mock(NoticeQueryRepository.class);
        var assessments = mock(NoticeAssessmentService.class);
        var warnings = mock(MultipleApplicationGuidanceService.class);
        when(warnings.findNotices(anyLong(), anySet())).thenThrow(new IllegalStateException());
        when(cards.findActiveSummaries(7)).thenReturn(List.of(
            new RecordSummary(2, "n", "LH", "공고", "SUBMITTED", "YOUTH", "GENERAL", "track"),
            new RecordSummary(1, null, null, "직접 입력", "UNKNOWN", null, null, null)));
        when(notices.findCurrentVersion("n")).thenReturn(Optional.of(new NoticeQueryRepository.NoticeVersion(
            10, "n", "url", 20, "v2", 2, null, null, "COMPLETE", "ACTIVE", "COMPLETE", "UNIT")));
        when(assessments.getAssessment(7, "n")).thenReturn(AssessmentResponse.withoutResult(JudgmentStatus.UPDATING));
        var service = new ActiveApplicationService(cards, new LinkedNoticeService(notices),
            new RecordAssessmentService(assessments), warnings, TestClocks.DEFAULT);

        var result = service.findApplications(7);
        assertThat(result.items()).hasSize(2);
        assertThat(result.items().getFirst().corrected()).isTrue();
        assertThat(result.items().getFirst().statusFlow()).isEqualTo("STANDARD");
        assertThat(result.items().getFirst().assessment()).isNotNull();
        assertThat(result.items().getFirst().assessment().assessmentState()).isEqualTo("UPDATING");
        assertThat(result.items().getFirst().assessment().rank()).isNull();
        assertThat(result.items().get(0).multipleApplicationNotice()).isNull();
        assertThat(result.items().get(1).statusFlow()).isNull();
        assertThat(result.items().get(1).assessment()).isNull();
    }

    @Test
    void winnerFirstNoticeUsesFlowWithoutDocumentTarget() {
        var cards = mock(ApplicationRecordQueryRepository.class);
        var notices = mock(NoticeQueryRepository.class);
        var warnings = mock(MultipleApplicationGuidanceService.class);
        when(cards.findActiveSummaries(7)).thenReturn(List.of(
            new RecordSummary(1, "n", "SH", "공고", "SUBMITTED", null, null, null)));
        when(notices.findCurrentVersion("n")).thenReturn(Optional.of(new NoticeQueryRepository.NoticeVersion(
            10, "n", "url", 20, "v1", 1, null, 0, "COMPLETE", "ACTIVE", "COMPLETE", "COMPLEX")));
        when(notices.findSchedule(20, 0)).thenReturn(List.of(
            new ScheduleItem("w", "WINNER_ANNOUNCE", null, null, "FIXED", LocalDate.of(2027, 1, 29), null,
                null, null, "당첨자 발표"),
            new ScheduleItem("d", "DOC_SUBMIT", null, null, "FIXED", LocalDate.of(2027, 2, 1), null,
                LocalDate.of(2027, 2, 3), null, "서류 제출")));
        var service = new ActiveApplicationService(cards,
            new LinkedNoticeService(notices), new RecordAssessmentService(mock(NoticeAssessmentService.class)),
            warnings, TestClocks.DEFAULT);

        assertThat(service.findApplications(7).items().getFirst().statusFlow()).isEqualTo("STANDARD_NO_DOC_TARGET");
    }
}
