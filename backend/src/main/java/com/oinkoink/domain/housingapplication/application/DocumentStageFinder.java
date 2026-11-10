package com.oinkoink.domain.housingapplication.application;

import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.domain.ApplicationFlowRule;
import com.oinkoink.domain.housingapplication.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.domain.DocumentStageRule;
import com.oinkoink.domain.housingapplication.domain.ScheduleEntry;
import com.oinkoink.domain.notice.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.ScheduleItem;

/**
 * 신청 기록이 연결한 공고의 현재 판본과 지금 서류 단계. 서류 목록(B20)과 서류 체크 저장(B16)이 같은 기준으로 단계를 정한다(-378).
 */
@Component
public class DocumentStageFinder {
    private final NoticeQueryRepository notices;

    public DocumentStageFinder(NoticeQueryRepository notices) {
        this.notices = notices;
    }

    /** 연결한 공고의 현재 판본. 직접 입력 기록이거나 공개한 분석(규칙 차수)이 없으면 null이다. */
    public @Nullable LinkedNotice findLinkedNotice(RecordSummary summary) {
        String noticeId = summary.noticeId();
        NoticeVersion version = noticeId == null ? null : notices.findCurrentVersion(noticeId).orElse(null);
        Integer revision = version == null ? null : version.ruleRevision();
        return version == null || revision == null ? null : new LinkedNotice(version, revision);
    }

    /**
     * 신청 상태와 공고 절차로 정한 지금 단계. 공고 절차를 모르면 서류 먼저 공고와 같이 본다({@link DocumentStageRule}).
     *
     * @param notice {@link #findLinkedNotice}의 결과. 없으면 null
     */
    public DocumentStage findCurrentStage(RecordSummary summary, @Nullable LinkedNotice notice) {
        ApplicationStatus status = ApplicationStatus.valueOf(summary.status());
        return DocumentStageRule.findCurrentStage(status, notice == null ? null : findFlow(notice));
    }

    private @Nullable ApplicationFlow findFlow(LinkedNotice notice) {
        List<ScheduleEntry> schedule = notices.findSchedule(notice.versionId(), notice.ruleRevision()).stream()
            .map(DocumentStageFinder::toEntry)
            .toList();
        return ApplicationFlowRule.decide(notice.version().supplyFrame(), schedule);
    }

    private static ScheduleEntry toEntry(ScheduleItem item) {
        return new ScheduleEntry(item.event(), item.trackId(), item.dateStatus(), item.startDate(), item.startTime(),
            item.endDate(), item.endTime(), item.sourceLabel());
    }

    /** 연결한 공고의 현재 판본과 공개한 규칙 차수. */
    public record LinkedNotice(NoticeVersion version, int ruleRevision) {
        public long versionId() {
            return version.noticeVersionId();
        }
    }
}
