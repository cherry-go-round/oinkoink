package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ActiveApplicationsResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ActiveApplicationsResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.MultipleApplicationGuidanceService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;

/** 회원의 진행 중({@code ApplicationScope.ACTIVE}) 신청 기록을 판정 요약·중복신청 안내와 함께 돌려준다(A22). */
@Service
public class ActiveApplicationService {
    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final LinkedNoticeService linkedNoticeService;
    private final RecordAssessmentService recordAssessmentService;
    private final MultipleApplicationGuidanceService notices;
    private final Clock clock;

    ActiveApplicationService(ApplicationRecordQueryRepository recordQueryRepository,
        LinkedNoticeService linkedNoticeService, RecordAssessmentService recordAssessmentService,
        MultipleApplicationGuidanceService notices, Clock clock) {
        this.recordQueryRepository = recordQueryRepository;
        this.linkedNoticeService = linkedNoticeService;
        this.recordAssessmentService = recordAssessmentService;
        this.notices = notices;
        this.clock = clock;
    }

    public ActiveApplicationsResponse findApplications(long memberId) {
        var records = recordQueryRepository.findActiveSummaries(memberId);
        Set<Long> ids = records.stream().map(RecordSummary::id).collect(Collectors.toSet());
        Map<Long, MultipleApplicationGuidanceResponse.Item> warnings = findWarnings(memberId, ids);
        return new ActiveApplicationsResponse(OffsetDateTime.now(clock),
            records.stream().map(summary -> toItem(memberId, summary, warnings.get(summary.id()))).toList());
    }

    private Map<Long, MultipleApplicationGuidanceResponse.Item> findWarnings(long memberId, Set<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        try {
            return notices.findNotices(memberId, ids);
        } catch (RuntimeException exception) {
            return Map.of();
        }
    }

    private Item toItem(long memberId, RecordSummary summary,
        MultipleApplicationGuidanceResponse.@Nullable Item warning) {
        var notice = linkedNoticeService.findNotice(summary);
        return new Item(Long.toString(summary.id()), summary.noticeId(), summary.agency(), summary.title(),
            notice.corrected(), notice.flow(), summary.status(), summary.applicantType(),
            summary.supplyClass(), recordAssessmentService.findAssessment(memberId, summary), warning);
    }
}
