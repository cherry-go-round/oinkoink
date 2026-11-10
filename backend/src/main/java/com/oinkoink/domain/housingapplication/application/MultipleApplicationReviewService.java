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
import java.util.stream.Stream;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.MultipleApplicationReviewQueryRepository.Context;
import com.oinkoink.domain.housingapplication.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.domain.MoveInClearRule;
import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule;
import com.oinkoink.domain.housingapplication.domain.ReserveReplacementRule;
import com.oinkoink.domain.housingapplication.domain.SameNoticeDateRule;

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

    /**
     * 본인의 카드별 제한 안내. 신규 공고가 없어도 제한의 비교 범위를 반환한다. 기록 간 대조 안내인 예비 지위 교체(312)와
     * 입주 명부 제외(380)를 포함한다.
     */
    public List<Review> findForRecords(long memberId, Set<Long> ids) {
        List<Context> contexts = query.findRecords(memberId, ids);
        List<Review> results = new ArrayList<>(review(contexts, null));
        results.addAll(pairReserveReplacements(contexts));
        results.addAll(pairMoveInClear(contexts, query.findMoveInSignals(memberId)));
        results.addAll(pairSameNoticeDates(contexts));
        return List.copyOf(results);
    }

    /** 신규 공고와 비교한다. 상품을 확인하지 못하면 제한 없음으로 단정하지 않고 안내를 생략한다. */
    public List<Review> findForNotice(long memberId, Set<Long> ids, String noticeId) {
        List<Review> results = new ArrayList<>(query.findNotice(noticeId)
            .map(target -> {
                List<Context> records = query.findRecords(memberId, ids).stream()
                    .filter(context -> !noticeId.equals(context.record().noticeId())).toList();
                List<Review> ordinary = new ArrayList<>(review(records, target.record().productKey()));
                ordinary.addAll(pairSameNoticeDates(records, target));
                return ordinary;
            })
            .orElseGet(() -> query.findProductKey(noticeId)
                .map(product -> review(query.findRecords(memberId, ids).stream()
                    .filter(context -> !noticeId.equals(context.record().noticeId())).toList(), product))
                .orElseGet(List::of)));
        query.findReserveNotice(noticeId).ifPresent(target -> {
            List<Context> records = query.findReserveRecordsForNotice(memberId, ids).stream()
                .filter(context -> !noticeId.equals(context.record().noticeId())).toList();
            results.addAll(pairReserveReplacements(records, target));
        });
        return List.copyOf(results);
    }

    private static List<Review> pairSameNoticeDates(List<Context> contexts) {
        var candidates = contexts.stream().map(context -> new SameNoticeDateRule.Candidate(
            context.applicationId(), context.record(), new SameNoticeDateRule.Facts(
                context.facts().noticeDate(), context.facts().noticeDateConfirmed()), findSameNoticeEvidence(context,
                    "SAME_NOTICE_DATE"))).toList();
        return toSameNoticeReviews(SameNoticeDateRule.pair(candidates), contexts);
    }

    private static List<Review> pairSameNoticeDates(List<Context> contexts, Context target) {
        var candidates = contexts.stream().map(context -> new SameNoticeDateRule.Candidate(
            context.applicationId(), context.record(), new SameNoticeDateRule.Facts(
                context.facts().noticeDate(), context.facts().noticeDateConfirmed()), findSameNoticeEvidence(context,
                    "SAME_NOTICE_DATE"))).toList();
        var targetCandidate = new SameNoticeDateRule.Candidate(0, target.record(), new SameNoticeDateRule.Facts(
            target.facts().noticeDate(), target.facts().noticeDateConfirmed()), findSameNoticeEvidence(target,
                "SAME_NOTICE_DATE"));
        return toSameNoticeReviews(SameNoticeDateRule.pair(candidates, targetCandidate), contexts);
    }

    private static List<Review> toSameNoticeReviews(List<SameNoticeDateRule.Pairing> pairings,
        List<Context> contexts) {
        Map<Long, Context> byId = contexts.stream()
            .collect(Collectors.toMap(Context::applicationId, Function.identity(), (first, next) -> first));
        return pairings.stream().map(pairing -> {
            Context record = Objects.requireNonNull(byId.get(pairing.applicationId()));
            var guidance = pairing.guidance();
            return new Review(pairing.applicationId(), record.sourceVersionId(), record.ruleRevision(),
                pairing.restrictionId(), List.of(), guidance);
        }).toList();
    }

    /** 근거 조항은 RESERVE_REPLACED가 검증을 통과하고 근거가 있는 첫 조항이다. 범위(compare_basis)는 보지 않는다. */
    private static List<Review> pairReserveReplacements(List<Context> contexts) {
        List<ReserveReplacementRule.Candidate> candidates = toCandidates(contexts, "RESERVE_REPLACED");
        return toReviews(ReserveReplacementRule.pair(candidates), contexts);
    }

    private static List<Review> pairReserveReplacements(List<Context> records, Context target) {
        List<ReserveReplacementRule.Candidate> candidates = toCandidates(records, "RESERVE_REPLACED");
        var targetRecord = new MultipleApplicationRule.Record(target.record().noticeId(), target.record().title(),
            target.record().productKey(), ApplicationStatus.RESERVE, false, null, false);
        var targetCandidate = new ReserveReplacementRule.Candidate(0, targetRecord, target.facts(),
            findEvidence(target, "RESERVE_REPLACED"));
        var pairings = ReserveReplacementRule.pair(candidates, targetCandidate);
        return toNoticeReviews(pairings, records, target);
    }

    private static List<Review> toNoticeReviews(List<ReserveReplacementRule.Pairing> pairings,
        List<Context> records, Context target) {
        Map<Long, Context> byId = records.stream()
            .collect(Collectors.toMap(Context::applicationId, Function.identity(), (first, next) -> first));
        return pairings.stream().map(pairing -> {
            Context owner = pairing.evidenceApplicationId() == 0 ? target
                : Objects.requireNonNull(byId.get(pairing.evidenceApplicationId()));
            return new Review(pairing.applicationId(), owner.sourceVersionId(), owner.ruleRevision(),
                pairing.restrictionId(), List.of(), pairing.guidance());
        }).toList();
    }

    /** 카드는 요청한 기록이고, 신호는 본인의 당첨·계약 완료 기록이다. 근거 조항은 MOVE_IN_CLEAR다. */
    private static List<Review> pairMoveInClear(List<Context> cards, List<Context> signals) {
        var pairings = MoveInClearRule.pair(toCandidates(cards, "MOVE_IN_CLEAR"),
            toCandidates(signals, "MOVE_IN_CLEAR"));
        return toReviews(pairings, Stream.concat(cards.stream(), signals.stream()).toList());
    }

    private static List<ReserveReplacementRule.Candidate> toCandidates(List<Context> contexts, String code) {
        return contexts.stream()
            .map(context -> new ReserveReplacementRule.Candidate(context.applicationId(), context.record(),
                context.facts(), findEvidence(context, code)))
            .toList();
    }

    /** 안내의 원문 버전·차수는 근거 조항을 가진 기록의 것이다. */
    private static List<Review> toReviews(List<ReserveReplacementRule.Pairing> pairings, List<Context> contexts) {
        Map<Long, Context> byId = contexts.stream()
            .collect(Collectors.toMap(Context::applicationId, Function.identity(), (first, next) -> first));
        return pairings.stream().map(pairing -> {
            Context owner = Objects.requireNonNull(byId.get(pairing.evidenceApplicationId()));
            return new Review(pairing.applicationId(), owner.sourceVersionId(), owner.ruleRevision(),
                pairing.restrictionId(), List.of(), pairing.guidance());
        }).toList();
    }

    private static ReserveReplacementRule.@Nullable Evidence findEvidence(Context context, String code) {
        for (var source : context.restrictions()) {
            var rule = source.rule();
            if (rule.codes().contains(code) && rule.validated() && !rule.evidenceClauseIds().isEmpty()) {
                return new ReserveReplacementRule.Evidence(source.restrictionId(), rule.evidenceClauseIds(),
                    rule.conflict());
            }
        }
        return null;
    }

    private static SameNoticeDateRule.@Nullable Evidence findSameNoticeEvidence(Context context, String code) {
        for (var source : context.restrictions()) {
            var rule = source.rule();
            if (rule.codes().contains(code) && rule.validated() && !rule.evidenceClauseIds().isEmpty()) {
                return new SameNoticeDateRule.Evidence(source.restrictionId(), rule.evidenceClauseIds(),
                    rule.conflict());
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
