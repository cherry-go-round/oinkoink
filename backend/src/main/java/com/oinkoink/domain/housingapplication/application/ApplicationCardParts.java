package com.oinkoink.domain.housingapplication.application;

import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.application.dto.response.ActiveApplicationsResponse.Assessment;
import com.oinkoink.domain.housingapplication.application.dto.response.ActiveApplicationsResponse.Rank;
import com.oinkoink.domain.housingapplication.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.domain.ApplicationFlowRule;
import com.oinkoink.domain.housingapplication.domain.ScheduleEntry;
import com.oinkoink.domain.judgment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.exception.AssessmentNotFoundException;
import com.oinkoink.domain.notice.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.NoticeVersion;

/** 홈(B1)과 내 신청(B2·B3)이 같은 규칙으로 채우는 카드 칸: 공고 현재 버전·신청 흐름·판정 요약. */
@Component
class ApplicationCardParts {
    private final NoticeQueryRepository notices;
    private final NoticeAssessmentService assessments;

    ApplicationCardParts(NoticeQueryRepository notices, NoticeAssessmentService assessments) {
        this.notices = notices;
        this.assessments = assessments;
    }

    /** 연결된 공고의 현재 버전과 그 일정. 직접 입력 기록이거나 공고가 없으면 비어 있다. */
    CardNotice findNotice(RecordSummary card) {
        NoticeVersion version = card.noticeId() == null ? null
            : notices.findCurrentVersion(card.noticeId()).orElse(null);
        if (version == null) {
            return new CardNotice(null, List.of());
        }
        Integer revision = version.ruleRevision();
        List<ScheduleEntry> schedule = revision == null ? List.of()
            : notices.findSchedule(version.noticeVersionId(), revision).stream()
                .map(item -> new ScheduleEntry(item.event(), item.trackId(), item.dateStatus(), item.startDate(),
                    item.startTime(), item.endDate(), item.endTime(), item.sourceLabel()))
                .toList();
        return new CardNotice(version, schedule);
    }

    /** 기록한 신청 구분의 판정 요약. 이전 판정은 보이지 않는다(-249). 신청 구분이 없으면 null. */
    @Nullable Assessment findAssessment(long memberId, RecordSummary card) {
        if (card.noticeId() == null || card.trackId() == null) {
            return null;
        }
        try {
            var response = assessments.getAssessment(memberId, card.noticeId());
            Rank rank = null;
            if (response.assessmentState() == JudgmentStatus.JUDGED) {
                var selected = response.tracks().stream().filter(track -> track.trackId().equals(card.trackId()))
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

    /**
     * @param version 공고 미연결이면 null
     * @param schedule 현재 버전·현재 규칙 차수의 일정. 공개한 차수가 없으면 빈 목록
     */
    record CardNotice(@Nullable NoticeVersion version, List<ScheduleEntry> schedule) {
        boolean corrected() {
            return version != null && version.corrected();
        }

        @Nullable String flow() {
            ApplicationFlow flow = decideFlow();
            return flow == null ? null : flow.name();
        }

        /** 공급 틀·일정으로 정한 신청 흐름. 직접 입력이거나 공급 틀을 모르면 null. */
        @Nullable ApplicationFlow decideFlow() {
            if (version == null) {
                return null;
            }
            return ApplicationFlowRule.decide(version.supplyFrame(), schedule);
        }
    }
}
