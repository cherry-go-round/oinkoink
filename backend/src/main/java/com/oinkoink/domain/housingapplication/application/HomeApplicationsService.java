package com.oinkoink.domain.housingapplication.application;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.application.ApplicationCardQuery.Card;
import com.oinkoink.domain.housingapplication.application.HomeApplicationsResponse.Item;

@Service
public class HomeApplicationsService {
    private final ApplicationCardQuery cards;
    private final ApplicationCardParts parts;
    private final ObjectProvider<MultipleApplicationNoticeQuery> noticeProvider;
    private final Clock clock;

    HomeApplicationsService(ApplicationCardQuery cards, ApplicationCardParts parts,
        ObjectProvider<MultipleApplicationNoticeQuery> noticeProvider, Clock clock) {
        this.cards = cards;
        this.parts = parts;
        this.noticeProvider = noticeProvider;
        this.clock = clock;
    }

    public HomeApplicationsResponse findApplications(long memberId) {
        var records = cards.findActiveCards(memberId);
        Set<Long> ids = records.stream().map(Card::id).collect(Collectors.toSet());
        Map<Long, MultipleApplicationNoticeResponse.Item> warnings = findWarnings(memberId, ids);
        return new HomeApplicationsResponse(OffsetDateTime.now(clock),
            records.stream().map(card -> toItem(memberId, card, warnings.get(card.id()))).toList());
    }

    private Map<Long, MultipleApplicationNoticeResponse.Item> findWarnings(long memberId, Set<Long> ids) {
        var provider = noticeProvider.getIfAvailable();
        if (provider == null || ids.isEmpty()) {
            return Map.of();
        }
        try {
            return provider.findNotices(memberId, ids);
        } catch (RuntimeException exception) {
            return Map.of();
        }
    }

    private Item toItem(long memberId, Card card, MultipleApplicationNoticeResponse.@Nullable Item warning) {
        var notice = parts.findNotice(card);
        return new Item(Long.toString(card.id()), card.noticeId(), card.agency(), card.title(),
            notice.corrected(), notice.flow(), card.status(), card.applicantType(),
            card.supplyClass(), parts.findAssessment(memberId, card), warning);
    }
}
