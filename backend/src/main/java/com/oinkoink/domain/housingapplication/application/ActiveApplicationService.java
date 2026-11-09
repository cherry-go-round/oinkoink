package com.oinkoink.domain.housingapplication.application;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.application.dto.response.ActiveApplicationsResponse;
import com.oinkoink.domain.housingapplication.application.dto.response.ActiveApplicationsResponse.Item;
import com.oinkoink.domain.housingapplication.application.dto.response.MultipleApplicationNoticeResponse;

/** 회원의 진행 중({@code ApplicationScope.ACTIVE}) 신청 기록을 판정 요약·중복신청 안내와 함께 돌려준다(A22). */
@Service
public class ActiveApplicationService {
    private final ApplicationRecordQueryRepository cards;
    private final ApplicationCardParts parts;
    private final MultipleApplicationNoticeService notices;
    private final Clock clock;

    ActiveApplicationService(ApplicationRecordQueryRepository cards, ApplicationCardParts parts,
        MultipleApplicationNoticeService notices, Clock clock) {
        this.cards = cards;
        this.parts = parts;
        this.notices = notices;
        this.clock = clock;
    }

    public ActiveApplicationsResponse findApplications(long memberId) {
        var records = cards.findActiveSummaries(memberId);
        Set<Long> ids = records.stream().map(RecordSummary::id).collect(Collectors.toSet());
        Map<Long, MultipleApplicationNoticeResponse.Item> warnings = findWarnings(memberId, ids);
        return new ActiveApplicationsResponse(OffsetDateTime.now(clock),
            records.stream().map(card -> toItem(memberId, card, warnings.get(card.id()))).toList());
    }

    private Map<Long, MultipleApplicationNoticeResponse.Item> findWarnings(long memberId, Set<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        try {
            return notices.findNotices(memberId, ids);
        } catch (RuntimeException exception) {
            return Map.of();
        }
    }

    private Item toItem(long memberId, RecordSummary card, MultipleApplicationNoticeResponse.@Nullable Item warning) {
        var notice = parts.findNotice(card);
        return new Item(Long.toString(card.id()), card.noticeId(), card.agency(), card.title(),
            notice.corrected(), notice.flow(), card.status(), card.applicantType(),
            card.supplyClass(), parts.findAssessment(memberId, card), warning);
    }
}
