package com.oinkoink.domain.housingapplication.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.MultipleApplicationReviewQuery.Context;
import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule;

/** 376·377가 공유하는 조회 시점 대조. HTTP 응답·표시 건수·정렬은 소비 API가 정한다. */
@Service
@Transactional(readOnly = true)
public class MultipleApplicationReviewService {
    private final MultipleApplicationReviewQuery query;
    private final Clock clock;

    public MultipleApplicationReviewService(MultipleApplicationReviewQuery query, Clock clock) {
        this.query = query;
        this.clock = clock;
    }

    /** 본인의 카드별 제한 안내. 신규 공고가 없어도 제한의 비교 범위를 반환한다. */
    public List<Review> findForRecords(long memberId, Set<Long> ids) {
        return review(query.findRecords(memberId, ids), null);
    }

    /** 신규 공고와 비교한다. 상품을 확인하지 못하면 제한 없음으로 단정하지 않고 안내를 생략한다. */
    public List<Review> findForNotice(long memberId, Set<Long> ids, String noticeId) {
        return query.findProductKey(noticeId)
            .map(product -> review(query.findRecords(memberId, ids).stream()
                .filter(context -> !noticeId.equals(context.record().noticeId())).toList(), product))
            .orElseGet(List::of);
    }

    private List<Review> review(List<Context> contexts, @Nullable String target) {
        LocalDate today = LocalDate.now(clock.withZone(ZoneId.of("Asia/Seoul")));
        List<Review> results = new ArrayList<>();
        for (Context context : contexts) {
            for (var source : context.restrictions()) {
                var rule = source.rule();
                var products = rule.productKeys().isEmpty() ? List.of(context.record().productKey())
                    : rule.productKeys();
                String product = target == null ? products.getFirst() : target;
                for (var guidance : MultipleApplicationRule.review(context.record(), context.procedure(), rule,
                    product, today)) {
                    results.add(new Review(context.applicationId(), context.sourceVersionId(),
                        context.ruleRevision(), source.restrictionId(), products, guidance));
                }
            }
        }
        return List.copyOf(results);
    }

    /** HTTP DTO가 아닌 공통 결과. 원문 조회에 필요한 기존 공고 버전과 외부 조항 ID를 보존한다. */
    public record Review(long applicationId, String sourceVersionId, int ruleRevision, String restrictionId,
        List<String> productKeys, MultipleApplicationRule.Guidance guidance) { }
}
