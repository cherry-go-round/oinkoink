package com.oinkoink.domain.housingapplication.applicationrecord.application.document;

import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentStageRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ApplicationFlowRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.ScheduleItem;

/**
 * 신청 기록이 연결한 공고의 현재 판본과 지금 서류 단계. 서류 목록(B20)과 서류 체크 저장(B16)이 같은 기준으로 단계를 정한다(-378).
 */
@Component
public class DocumentStageFinder {
    private final NoticeQueryRepository noticeQueryRepository;

    public DocumentStageFinder(NoticeQueryRepository noticeQueryRepository) {
        this.noticeQueryRepository = noticeQueryRepository;
    }

    /**
     * 연결한 공고의 현재 판본. 직접 입력 기록이거나 공개한 분석(규칙 차수)이 없으면 null이다.
     *
     * @param noticeId 기록이 연결한 서비스 공고 id. 직접 입력 기록이면 null
     */
    public @Nullable LinkedNotice findLinkedNotice(@Nullable String noticeId) {
        NoticeVersion version = noticeId == null ? null
            : noticeQueryRepository.findCurrentVersion(noticeId).orElse(null);
        Integer revision = version == null ? null : version.ruleRevision();
        return version == null || revision == null ? null : new LinkedNotice(version, revision);
    }

    /**
     * 신청 상태와 공고 절차로 정한 지금 단계. 공고 절차를 모르면 서류 먼저 공고와 같이 본다({@link DocumentStageRule}).
     *
     * @param notice {@link #findLinkedNotice}의 결과. 없으면 null
     */
    public DocumentStage findCurrentStage(ApplicationStatus status, @Nullable LinkedNotice notice) {
        return DocumentStageRule.findCurrentStage(status, notice == null ? null : findFlow(notice));
    }

    private @Nullable ApplicationFlow findFlow(LinkedNotice notice) {
        List<ScheduleEntry> schedule = noticeQueryRepository.findSchedule(notice.versionId(), notice.ruleRevision())
            .stream()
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
