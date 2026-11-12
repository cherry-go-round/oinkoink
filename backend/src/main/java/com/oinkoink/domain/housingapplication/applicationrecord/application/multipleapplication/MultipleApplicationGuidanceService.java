package com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchService.RestrictionMatch;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse.Item;

/** 신청 기록 카드의 중복신청 안내(B15·B1). 대조는 188 공통 규칙이고 여기서는 대상 기록과 카드별 대표 안내를 정한다. */
@Service
@Transactional(readOnly = true)
public class MultipleApplicationGuidanceService {
    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final RestrictionMatchService matchService;

    public MultipleApplicationGuidanceService(ApplicationRecordQueryRepository recordQueryRepository,
        RestrictionMatchService matchService) {
        this.recordQueryRepository = recordQueryRepository;
        this.matchService = matchService;
    }

    /** 대조 오류는 그대로 전달한다. 빈 목록은 제한 없음으로 읽힐 수 있어 실패를 대신하지 않는다. */
    public MultipleApplicationGuidanceResponse findActiveNotices(long memberId) {
        Set<Long> ids = recordQueryRepository.findActiveSummaries(memberId).stream()
            .map(RecordSummary::id).collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return new MultipleApplicationGuidanceResponse(0, List.of());
        }
        return matchRecords(memberId, ids);
    }

    /** 카드에는 한 줄만 쓰므로 표시 순서가 가장 앞선 안내를 고른다. 없는 기록은 안내가 없거나 확인하지 못한 것이다. */
    public Map<Long, Item> findNotices(long memberId, Set<Long> ids) {
        return matchRecords(memberId, ids).items().stream()
            .collect(Collectors.toMap(item -> Long.valueOf(item.applicationId()), Function.identity(),
                (first, next) -> first));
    }

    private MultipleApplicationGuidanceResponse matchRecords(long memberId, Set<Long> ids) {
        List<RestrictionMatch> matches = matchService.findForRecords(memberId, ids);
        return MultipleApplicationGuidanceAssembler.toResponse(matches, matchService.findProductNames(matches));
    }
}
