package com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchService.RestrictionMatch;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse.FutureReserveImpact;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse.Item;

/** B14·B15·B1이 같은 순서와 모양으로 안내를 내리도록 대조 결과를 응답으로 조립한다. */
public final class MultipleApplicationGuidanceAssembler {
    /**
     * 지금 신청 불가 먼저, 같은 라벨은 최근 등록 기록 먼저. 한 기록에서 겹치면 입주 명부 제외(380)는 다른 안내 뒤에 둔다.
     * 이미 예비 지위가 없어졌을 수 있는 안내가 앞으로 입주하면 빠질 안내보다 급하다. 다른 안내끼리의 순서는 바꾸지 않는다.
     */
    private static final Comparator<RestrictionMatch> DISPLAY_ORDER =
        Comparator.comparing((RestrictionMatch match) -> match.guidance().label())
            .thenComparing(RestrictionMatch::applicationId, Comparator.reverseOrder())
            .thenComparing(match -> "MOVE_IN_CLEAR".equals(match.guidance().restrictionCode()))
            .thenComparing(RestrictionMatch::restrictionId);

    private MultipleApplicationGuidanceAssembler() {
    }

    /** {@code productNames}는 대조 서비스가 읽은 상품 키별 표시명이다. */
    public static MultipleApplicationGuidanceResponse toResponse(List<RestrictionMatch> matches,
        Map<String, String> productNames) {
        List<Item> items = matches.stream()
            .sorted(DISPLAY_ORDER)
            .map(match -> toItem(match, productNames))
            .toList();
        return new MultipleApplicationGuidanceResponse(items.size(), items);
    }

    private static Item toItem(RestrictionMatch match, Map<String, String> productNames) {
        var guidance = match.guidance();
        var impact = guidance.futureReserveImpact();
        return new Item(
            Long.toString(match.applicationId()),
            match.restrictionId(),
            guidance.restrictionCode(),
            guidance.label(),
            guidance.wording(),
            guidance.sourceNoticeId(),
            guidance.sourceNoticeName(),
            guidance.releaseEvent(),
            guidance.releaseDate(),
            guidance.regionCheckRequired(),
            findSameTypeNames(match.productKeys(), productNames),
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
