package com.oinkoink.domain.housingapplication.applicationrecord.application;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ActiveApplicationsResponse.Assessment;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ActiveApplicationsResponse.Rank;
import com.oinkoink.domain.judgment.assessment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentNotFoundException;

/**
 * 신청 기록에 적힌 신청 구분 하나의 판정 요약을 judgment 모듈에서 읽는다. judgment의 {@link NoticeAssessmentService}가 공고
 * 단위라면 이 서비스는 기록 단위다.
 */
@Service
class RecordAssessmentService {
    private final NoticeAssessmentService assessments;

    RecordAssessmentService(NoticeAssessmentService assessments) {
        this.assessments = assessments;
    }

    /** 기록한 신청 구분의 판정 요약. 이전 판정은 보이지 않는다(-249). 신청 구분이 없으면 null. */
    @Nullable Assessment findAssessment(long memberId, RecordSummary summary) {
        if (summary.noticeId() == null || summary.trackId() == null) {
            return null;
        }
        try {
            var response = assessments.getAssessment(memberId, summary.noticeId());
            Rank rank = null;
            if (response.assessmentState() == JudgmentStatus.JUDGED) {
                var selected = response.tracks().stream().filter(track -> track.trackId().equals(summary.trackId()))
                    .findFirst().orElse(null);
                if (selected != null && selected.rank() != null) {
                    rank = new Rank(selected.rank().state(), selected.rank().value());
                }
            }
            return new Assessment(response.assessmentState().name(),
                response.failureReason() == null ? null : response.failureReason().name(), rank);
        } catch (AssessmentNotFoundException exception) {
            return new Assessment("NOT_EVALUATED", null, null);
        }
    }
}
