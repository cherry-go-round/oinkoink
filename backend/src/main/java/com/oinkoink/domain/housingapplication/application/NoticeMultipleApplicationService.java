package com.oinkoink.domain.housingapplication.application;

import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.ApplicationCardQuery.Card;
import com.oinkoink.domain.housingapplication.application.NoticeMultipleApplicationResponse.Item;
import com.oinkoink.domain.housingapplication.application.NoticeMultipleApplicationReviewSource.Review;
import com.oinkoink.domain.notice.application.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.application.NoticeQuery;

/** 공고 상세 중복신청 안내(B14). 대조는 188 공통 규칙이고 여기서는 대상 기록·표시 순서·건수를 정한다. */
@Service
@Transactional(readOnly = true)
public class NoticeMultipleApplicationService {
    /** 지금 신청 불가 먼저, 같은 라벨은 최근 등록 기록 먼저. */
    private static final Comparator<Review> DISPLAY_ORDER = Comparator.comparing(Review::label)
        .thenComparing(Review::applicationId, Comparator.reverseOrder())
        .thenComparing(Review::restrictionId);

    private final NoticeQuery noticeQuery;
    private final ApplicationCardQuery cards;
    private final ObjectProvider<NoticeMultipleApplicationReviewSource> sourceProvider;

    public NoticeMultipleApplicationService(NoticeQuery noticeQuery, ApplicationCardQuery cards,
        ObjectProvider<NoticeMultipleApplicationReviewSource> sourceProvider) {
        this.noticeQuery = noticeQuery;
        this.cards = cards;
        this.sourceProvider = sourceProvider;
    }

    /**
     * 대조 오류는 그대로 전달한다. 빈 목록은 제한 없음으로 읽힐 수 있어 실패를 대신하지 않는다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public NoticeMultipleApplicationResponse findNotices(long memberId, String noticeId) {
        if (noticeQuery.findCurrentVersion(noticeId).isEmpty()) {
            throw new NoticeDetailNotFoundException(noticeId);
        }
        Set<Long> ids = cards.findActiveCards(memberId).stream().map(Card::id).collect(Collectors.toSet());
        var source = sourceProvider.getIfAvailable();
        if (source == null || ids.isEmpty()) {
            return new NoticeMultipleApplicationResponse(0, List.of());
        }
        List<Item> items = source.findReviews(memberId, ids, noticeId).stream()
            .sorted(DISPLAY_ORDER)
            .map(NoticeMultipleApplicationService::toItem)
            .toList();
        return new NoticeMultipleApplicationResponse(items.size(), items);
    }

    private static Item toItem(Review review) {
        return new Item(Long.toString(review.applicationId()), review.restrictionId(), review.restrictionCode(),
            review.label(), review.message(), review.sourceNoticeId());
    }
}
