package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ApplicationFlowRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;

/**
 * 신청 기록에 연결된 공고의 현재 버전과 일정을 notice 모듈에서 읽는다. 진행 중 기록·내 신청·상태 변경·상태 확인이 같은 규칙으로
 * 공고 정정 여부와 신청 흐름을 정하도록 한 곳에 둔다.
 */
@Service
public class LinkedNoticeService {
    private final NoticeQueryRepository noticeQueryRepository;

    LinkedNoticeService(NoticeQueryRepository noticeQueryRepository) {
        this.noticeQueryRepository = noticeQueryRepository;
    }

    /** 연결된 공고의 현재 버전과 그 일정. 직접 입력 기록이거나 공고가 없으면 비어 있다. */
    public LinkedNotice findNotice(RecordSummary summary) {
        return findNotice(summary.noticeId());
    }

    /**
     * 공고의 현재 버전과 그 일정. 저장한 주택의 공고(F6, -535)처럼 신청 기록이 없을 때도 같은 규칙으로 읽는다.
     *
     * @param noticeId 서비스 공고 id. null이거나 없는 공고면 비어 있다
     */
    public LinkedNotice findNotice(@Nullable String noticeId) {
        // 찜 영역과 각자의 모델을 유지한다(ADR 0027).
        //noinspection DuplicatedCode
        NoticeVersion version = noticeId == null ? null
            : noticeQueryRepository.findCurrentVersion(noticeId).orElse(null);
        if (version == null) {
            return new LinkedNotice(null, List.of());
        }
        Integer revision = version.ruleRevision();
        List<ScheduleEntry> schedule = revision == null ? List.of()
            : noticeQueryRepository.findSchedule(version.noticeVersionId(), revision).stream()
                .map(item -> new ScheduleEntry(item.event(), item.trackId(), item.dateStatus(), item.startDate(),
                    item.startTime(), item.endDate(), item.endTime(), item.sourceLabel()))
                .toList();
        return new LinkedNotice(version, schedule);
    }

    /**
     * @param version 공고 미연결이면 null
     * @param schedule 현재 버전·현재 규칙 차수의 일정. 공개한 차수가 없으면 빈 목록
     */
    public record LinkedNotice(@Nullable NoticeVersion version, List<ScheduleEntry> schedule) {
        boolean corrected() {
            return version != null && version.corrected();
        }

        @Nullable String flow() {
            ApplicationFlow flow = decideFlow();
            return flow == null ? null : flow.name();
        }

        /** 공급 틀·일정으로 정한 신청 흐름. 직접 입력이거나 공급 틀을 모르면 null. */
        public @Nullable ApplicationFlow decideFlow() {
            if (version == null) {
                return null;
            }
            return ApplicationFlowRule.decide(version.supplyFrame(), schedule);
        }
    }
}
