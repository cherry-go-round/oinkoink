package com.oinkoink.domain.housingapplication.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.MultipleApplicationReviewQueryRepository.Context;
import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule;
import com.oinkoink.domain.housingapplication.domain.ReserveReplacementRule;

/** 376·377가 공유하는 조회 시점 대조. HTTP 응답·표시 건수·정렬은 소비 API가 정한다. */
@Service
@Transactional(readOnly = true)
public class MultipleApplicationReviewService {
    private final MultipleApplicationReviewQueryRepository query;
    private final Clock clock;

    public MultipleApplicationReviewService(MultipleApplicationReviewQueryRepository query, Clock clock) {
        this.query = query;
        this.clock = clock;
    }

    /** 본인의 카드별 제한 안내. 신규 공고가 없어도 제한의 비교 범위를 반환한다. 기록 간 예비 지위 교체 안내(312)를 포함한다. */
    public List<Review> findForRecords(long memberId, Set<Long> ids) {
        List<Context> contexts = query.findRecords(memberId, ids);
        List<Review> results = new ArrayList<>(review(contexts, null));
        results.addAll(pairReserveReplacements(contexts));
        return List.copyOf(results);
    }

    /** 신규 공고와 비교한다. 상품을 확인하지 못하면 제한 없음으로 단정하지 않고 안내를 생략한다. */
    public List<Review> findForNotice(long memberId, Set<Long> ids, String noticeId) {
        return query.findProductKey(noticeId)
            .map(product -> review(query.findRecords(memberId, ids).stream()
                .filter(context -> !noticeId.equals(context.record().noticeId())).toList(), product))
            .orElseGet(List::of);
    }

    /** 근거 조항은 RESERVE_REPLACED가 검증을 통과하고 근거가 있는 첫 조항이다. 범위(compare_basis)는 보지 않는다. */
    private static List<Review> pairReserveReplacements(List<Context> contexts) {
        Map<Long, Context> byId = contexts.stream()
            .collect(Collectors.toMap(Context::applicationId, Function.identity(), (first, next) -> first));
        List<ReserveReplacementRule.Candidate> candidates = contexts.stream()
            .map(context -> new ReserveReplacementRule.Candidate(context.applicationId(), context.record(),
                context.facts(), findReplacementEvidence(context)))
            .toList();
        return ReserveReplacementRule.pair(candidates).stream().map(pairing -> {
            Context owner = Objects.requireNonNull(byId.get(pairing.evidenceApplicationId()));
            return new Review(pairing.applicationId(), owner.sourceVersionId(), owner.ruleRevision(),
                pairing.restrictionId(), List.of(), pairing.guidance());
        }).toList();
    }

    private static ReserveReplacementRule.@Nullable Evidence findReplacementEvidence(Context context) {
        for (var source : context.restrictions()) {
            var rule = source.rule();
            if (rule.codes().contains("RESERVE_REPLACED") && rule.validated() && !rule.evidenceClauseIds().isEmpty()) {
                return new ReserveReplacementRule.Evidence(source.restrictionId(), rule.evidenceClauseIds());
            }
        }
        return null;
    }

    private List<Review> review(List<Context> contexts, @Nullable String target) {
        LocalDate today = LocalDate.now(clock);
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
