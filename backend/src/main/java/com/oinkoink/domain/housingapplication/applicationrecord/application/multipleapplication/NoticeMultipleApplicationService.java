package com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchService.RestrictionMatch;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;

/** 공고 상세 중복신청 안내(B14). 대조는 188 공통 규칙이고 여기서는 대상 기록을 정한다. */
@Service
@Transactional(readOnly = true)
public class NoticeMultipleApplicationService {
    private final NoticeQueryRepository noticeQueryRepository;
    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final RestrictionMatchService matchService;

    public NoticeMultipleApplicationService(NoticeQueryRepository noticeQueryRepository,
        ApplicationRecordQueryRepository recordQueryRepository,
        RestrictionMatchService matchService) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.recordQueryRepository = recordQueryRepository;
        this.matchService = matchService;
    }

    /**
     * 대조 오류는 그대로 전달한다. 빈 목록은 제한 없음으로 읽힐 수 있어 실패를 대신하지 않는다.
     * 이 공고에 이미 진행 중 기록이 있으면 신청 순서를 알 수 없으므로 신청 제한 안내를 고친다(-333).
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public MultipleApplicationGuidanceResponse findNotices(long memberId, String noticeId) {
        if (noticeQueryRepository.findCurrentVersion(noticeId).isEmpty()) {
            throw new NoticeDetailNotFoundException(noticeId);
        }
        List<RecordSummary> records = recordQueryRepository.findActiveSummaries(memberId);
        Set<Long> ids = records.stream().map(RecordSummary::id).collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return new MultipleApplicationGuidanceResponse(0, List.of());
        }
        List<RestrictionMatch> found = matchService.findForNotice(memberId, ids, noticeId);
        boolean applied = records.stream().anyMatch(record -> noticeId.equals(record.noticeId()));
        List<RestrictionMatch> matches = applied ? reviewForAppliedNotice(found) : found;
        return MultipleApplicationGuidanceAssembler.toResponse(matches, matchService.findProductNames(matches));
    }

    private static List<RestrictionMatch> reviewForAppliedNotice(List<RestrictionMatch> found) {
        return found.stream()
            .flatMap(match -> MultipleApplicationRule.reviewForAppliedNotice(match.guidance())
                .map(guidance -> new RestrictionMatch(match.applicationId(), match.sourceVersionId(),
                    match.ruleRevision(), match.restrictionId(), match.productKeys(), guidance))
                .stream())
            .toList();
    }
}
