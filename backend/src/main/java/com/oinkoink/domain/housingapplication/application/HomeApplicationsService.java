package com.oinkoink.domain.housingapplication.application;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.application.ApplicationCardQuery.Card;
import com.oinkoink.domain.housingapplication.application.HomeApplicationsResponse.Assessment;
import com.oinkoink.domain.housingapplication.application.HomeApplicationsResponse.Item;
import com.oinkoink.domain.housingapplication.application.HomeApplicationsResponse.MultipleApplicationNotice;
import com.oinkoink.domain.housingapplication.application.HomeApplicationsResponse.Rank;
import com.oinkoink.domain.judgment.application.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.notice.application.NoticeQuery;
import com.oinkoink.domain.notice.application.NoticeQuery.NoticeVersion;

@Service
public class HomeApplicationsService {
    private final ApplicationCardQuery cards;
    private final NoticeQuery notices;
    private final NoticeAssessmentService assessments;
    private final ObjectProvider<MultipleApplicationNoticeQuery> noticeProvider;
    private final Clock clock;

    public HomeApplicationsService(ApplicationCardQuery cards, NoticeQuery notices,
        NoticeAssessmentService assessments, ObjectProvider<MultipleApplicationNoticeQuery> noticeProvider,
        Clock clock) {
        this.cards = cards;
        this.notices = notices;
        this.assessments = assessments;
        this.noticeProvider = noticeProvider;
        this.clock = clock;
    }

    public HomeApplicationsResponse findApplications(long memberId) {
        var records = cards.findActiveCards(memberId);
        Set<Long> ids = records.stream().map(Card::id).collect(Collectors.toSet());
        Map<Long, MultipleApplicationNotice> warnings = findWarnings(memberId, ids);
        return new HomeApplicationsResponse(OffsetDateTime.now(clock.withZone(ZoneId.of("Asia/Seoul"))),
            records.stream().map(card -> toItem(memberId, card, warnings.get(card.id()))).toList());
    }

    private Map<Long, MultipleApplicationNotice> findWarnings(long memberId, Set<Long> ids) {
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

    private Item toItem(long memberId, Card card, @Nullable MultipleApplicationNotice warning) {
        NoticeVersion version = card.noticeId() == null ? null
            : notices.findCurrentVersion(card.noticeId()).orElse(null);
        return new Item(Long.toString(card.id()), card.noticeId(), card.agency(), card.title(),
            version != null && version.versionNo() > 1, flow(version), card.status(), card.applicantType(),
            card.supplyClass(), assessment(memberId, card), warning);
    }

    private @Nullable Assessment assessment(long memberId, Card card) {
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

    private @Nullable String flow(@Nullable NoticeVersion version) {
        if (version == null || version.supplyFrame() == null) {
            return null;
        }
        return switch (version.supplyFrame()) {
            case "COMPLEX", "UNIT" -> "STANDARD";
            case "SEARCH" -> "HOUSING_SEARCH";
            default -> null;
        };
    }
}
