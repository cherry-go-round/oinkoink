package com.oinkoink.domain.housingapplication.application;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import com.oinkoink.domain.housingapplication.application.MultipleApplicationReviewService.Review;
import com.oinkoink.domain.housingapplication.application.dto.response.MultipleApplicationNoticeResponse;
import com.oinkoink.domain.housingapplication.application.dto.response.MultipleApplicationNoticeResponse.FutureReserveImpact;
import com.oinkoink.domain.housingapplication.application.dto.response.MultipleApplicationNoticeResponse.Item;

/** B14·B15·B1이 같은 순서와 모양으로 안내를 내리도록 대조 결과를 응답으로 조립한다. */
@Component
public class MultipleApplicationNoticeAssembler {
    /**
     * 지금 신청 불가 먼저, 같은 라벨은 최근 등록 기록 먼저. 한 카드에서 겹치면 입주 명부 제외(380)는 다른 안내 뒤에 둔다.
     * 이미 예비 지위가 없어졌을 수 있는 안내가 앞으로 입주하면 빠질 안내보다 급하다. 다른 안내끼리의 순서는 바꾸지 않는다.
     */
    private static final Comparator<Review> DISPLAY_ORDER =
        Comparator.comparing((Review review) -> review.guidance().label())
            .thenComparing(Review::applicationId, Comparator.reverseOrder())
            .thenComparing(review -> "MOVE_IN_CLEAR".equals(review.guidance().restrictionCode()))
            .thenComparing(Review::restrictionId);

    private final MultipleApplicationReviewQueryRepository query;

    public MultipleApplicationNoticeAssembler(MultipleApplicationReviewQueryRepository query) {
        this.query = query;
    }

    public MultipleApplicationNoticeResponse toResponse(List<Review> reviews) {
        Set<String> productKeys = reviews.stream()
            .flatMap(review -> review.productKeys().stream())
            .collect(Collectors.toSet());
        Map<String, String> productNames = query.findProductNames(productKeys);
        List<Item> items = reviews.stream()
            .sorted(DISPLAY_ORDER)
            .map(review -> toItem(review, productNames))
            .toList();
        return new MultipleApplicationNoticeResponse(items.size(), items);
    }

    private static Item toItem(Review review, Map<String, String> productNames) {
        var guidance = review.guidance();
        var impact = guidance.futureReserveImpact();
        return new Item(
            Long.toString(review.applicationId()),
            review.restrictionId(),
            guidance.restrictionCode(),
            guidance.label(),
            guidance.wording(),
            guidance.sourceNoticeId(),
            guidance.sourceNoticeName(),
            guidance.releaseEvent(),
            guidance.releaseDate(),
            guidance.regionCheckRequired(),
            findSameTypeNames(review.productKeys(), productNames),
            guidance.counterpartNoticeId(),
            guidance.counterpartNoticeName(),
            guidance.counterpartStatus() == null ? null : guidance.counterpartStatus().name(),
            guidance.recordNoticeId(), guidance.recordNoticeName(),
            guidance.recordStatus() == null ? null : guidance.recordStatus().name(), guidance.recordNoticeDate(),
            impact == null ? null : new FutureReserveImpact(impact.affectedNoticeId(), impact.affectedNoticeName()));
    }

    private static List<String> findSameTypeNames(List<String> productKeys, Map<String, String> productNames) {
        if (!productNames.keySet().containsAll(productKeys)) {
            return List.of();
        }
        return productKeys.stream().map(productNames::get).toList();
    }
}
