package com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication;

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

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchQueryRepository.MatchRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MoveInClearRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.ReserveReplacementRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.SameNoticeDateRule;

/** 376·377가 공유하는 조회 시점 대조. HTTP 응답·표시 건수·정렬은 소비 API가 정한다. */
@Service
@Transactional(readOnly = true)
public class RestrictionMatchService {
    private final RestrictionMatchQueryRepository matchQueryRepository;
    private final Clock clock;

    public RestrictionMatchService(RestrictionMatchQueryRepository matchQueryRepository, Clock clock) {
        this.matchQueryRepository = matchQueryRepository;
        this.clock = clock;
    }

    /**
     * 본인의 기록별 제한 안내. 신규 공고가 없어도 제한의 비교 범위를 반환한다. 기록 간 대조 안내인 예비 지위 교체(312)와
     * 입주 명부 제외(380)를 포함한다.
     */
    public List<RestrictionMatch> findForRecords(long memberId, Set<Long> ids) {
        List<MatchRecord> records = matchQueryRepository.findRecords(memberId, ids);
        List<RestrictionMatch> results = new ArrayList<>(matchRestrictions(records, null));
        results.addAll(pairReserveReplacements(records));
        results.addAll(pairMoveInClear(records, matchQueryRepository.findMoveInSignals(memberId)));
        results.addAll(pairSameNoticeDates(records));
        return List.copyOf(results);
    }

    /** 신규 공고와 비교한다. 상품을 확인하지 못하면 제한 없음으로 단정하지 않고 안내를 생략한다. */
    public List<RestrictionMatch> findForNotice(long memberId, Set<Long> ids, String noticeId) {
        List<RestrictionMatch> results = new ArrayList<>(matchQueryRepository.findNotice(noticeId)
            .map(target -> {
                List<MatchRecord> records = matchQueryRepository.findRecords(memberId, ids).stream()
                    .filter(matchRecord -> !noticeId.equals(matchRecord.record().noticeId())).toList();
                List<RestrictionMatch> ordinary =
                    new ArrayList<>(matchRestrictions(records, target.record().productKey()));
                ordinary.addAll(pairSameNoticeDates(records, target));
                return ordinary;
            })
            .orElseGet(() -> matchQueryRepository.findProductKey(noticeId)
                .map(product -> matchRestrictions(matchQueryRepository.findRecords(memberId, ids).stream()
                    .filter(matchRecord -> !noticeId.equals(matchRecord.record().noticeId())).toList(), product))
                .orElseGet(List::of)));
        matchQueryRepository.findReserveNotice(noticeId).ifPresent(target -> {
            List<MatchRecord> records = matchQueryRepository.findReserveRecordsForNotice(memberId, ids).stream()
                .filter(matchRecord -> !noticeId.equals(matchRecord.record().noticeId())).toList();
            results.addAll(pairReserveReplacements(records, target));
        });
        return List.copyOf(results);
    }

    /** 대조 결과에 나온 비교 범위 상품 키별 표시명. 매핑이 없는 키는 결과에 없다. */
    public Map<String, String> findProductNames(List<RestrictionMatch> matches) {
        Set<String> productKeys = matches.stream()
            .flatMap(match -> match.productKeys().stream())
            .collect(Collectors.toSet());
        return matchQueryRepository.findProductNames(productKeys);
    }

    private static List<RestrictionMatch> pairSameNoticeDates(List<MatchRecord> records) {
        var candidates = records.stream().map(matchRecord -> new SameNoticeDateRule.Candidate(
            matchRecord.applicationId(), matchRecord.record(), new SameNoticeDateRule.Facts(
                matchRecord.facts().noticeDate(), matchRecord.facts().noticeDateConfirmed()),
            findSameNoticeEvidence(matchRecord, "SAME_NOTICE_DATE"))).toList();
        return toSameNoticeMatches(SameNoticeDateRule.pair(candidates), records);
    }

    private static List<RestrictionMatch> pairSameNoticeDates(List<MatchRecord> records, MatchRecord target) {
        var candidates = records.stream().map(matchRecord -> new SameNoticeDateRule.Candidate(
            matchRecord.applicationId(), matchRecord.record(), new SameNoticeDateRule.Facts(
                matchRecord.facts().noticeDate(), matchRecord.facts().noticeDateConfirmed()),
            findSameNoticeEvidence(matchRecord, "SAME_NOTICE_DATE"))).toList();
        var targetCandidate = new SameNoticeDateRule.Candidate(0, target.record(), new SameNoticeDateRule.Facts(
            target.facts().noticeDate(), target.facts().noticeDateConfirmed()), findSameNoticeEvidence(target,
                "SAME_NOTICE_DATE"));
        return toSameNoticeMatches(SameNoticeDateRule.pair(candidates, targetCandidate), records);
    }

    private static List<RestrictionMatch> toSameNoticeMatches(List<SameNoticeDateRule.Pairing> pairings,
        List<MatchRecord> records) {
        Map<Long, MatchRecord> byId = records.stream()
            .collect(Collectors.toMap(MatchRecord::applicationId, Function.identity(), (first, next) -> first));
        return pairings.stream().map(pairing -> {
            MatchRecord record = Objects.requireNonNull(byId.get(pairing.applicationId()));
            var guidance = pairing.guidance();
            return new RestrictionMatch(pairing.applicationId(), record.sourceVersionId(), record.ruleRevision(),
                pairing.restrictionId(), List.of(), guidance);
        }).toList();
    }

    /** 근거 조항은 RESERVE_REPLACED가 검증을 통과하고 근거가 있는 첫 조항이다. 범위(compare_basis)는 보지 않는다. */
    private static List<RestrictionMatch> pairReserveReplacements(List<MatchRecord> records) {
        List<ReserveReplacementRule.Candidate> candidates = toCandidates(records, "RESERVE_REPLACED");
        return toMatches(ReserveReplacementRule.pair(candidates), records);
    }

    private static List<RestrictionMatch> pairReserveReplacements(List<MatchRecord> records, MatchRecord target) {
        List<ReserveReplacementRule.Candidate> candidates = toCandidates(records, "RESERVE_REPLACED");
        var targetRecord = new MultipleApplicationRule.Record(target.record().noticeId(), target.record().title(),
            target.record().productKey(), ApplicationStatus.RESERVE, false, null, false);
        var targetCandidate = new ReserveReplacementRule.Candidate(0, targetRecord, target.facts(),
            findEvidence(target, "RESERVE_REPLACED"));
        var pairings = ReserveReplacementRule.pair(candidates, targetCandidate);
        return toNoticeMatches(pairings, records, target);
    }

    private static List<RestrictionMatch> toNoticeMatches(List<ReserveReplacementRule.Pairing> pairings,
        List<MatchRecord> records, MatchRecord target) {
        Map<Long, MatchRecord> byId = records.stream()
            .collect(Collectors.toMap(MatchRecord::applicationId, Function.identity(), (first, next) -> first));
        return pairings.stream().map(pairing -> {
            MatchRecord owner = pairing.evidenceApplicationId() == 0 ? target
                : Objects.requireNonNull(byId.get(pairing.evidenceApplicationId()));
            return new RestrictionMatch(pairing.applicationId(), owner.sourceVersionId(), owner.ruleRevision(),
                pairing.restrictionId(), List.of(), pairing.guidance());
        }).toList();
    }

    /** 대상은 요청한 기록이고, 신호는 본인의 당첨·계약 완료 기록이다. 근거 조항은 MOVE_IN_CLEAR다. */
    private static List<RestrictionMatch> pairMoveInClear(List<MatchRecord> records, List<MatchRecord> signals) {
        var pairings = MoveInClearRule.pair(toCandidates(records, "MOVE_IN_CLEAR"),
            toCandidates(signals, "MOVE_IN_CLEAR"));
        return toMatches(pairings, Stream.concat(records.stream(), signals.stream()).toList());
    }

    private static List<ReserveReplacementRule.Candidate> toCandidates(List<MatchRecord> records, String code) {
        return records.stream()
            .map(matchRecord -> new ReserveReplacementRule.Candidate(matchRecord.applicationId(),
                matchRecord.record(), matchRecord.facts(), findEvidence(matchRecord, code)))
            .toList();
    }

    /** 안내의 원문 버전·차수는 근거 조항을 가진 기록의 것이다. */
    private static List<RestrictionMatch> toMatches(List<ReserveReplacementRule.Pairing> pairings,
        List<MatchRecord> records) {
        Map<Long, MatchRecord> byId = records.stream()
            .collect(Collectors.toMap(MatchRecord::applicationId, Function.identity(), (first, next) -> first));
        return pairings.stream().map(pairing -> {
            MatchRecord owner = Objects.requireNonNull(byId.get(pairing.evidenceApplicationId()));
            return new RestrictionMatch(pairing.applicationId(), owner.sourceVersionId(), owner.ruleRevision(),
                pairing.restrictionId(), List.of(), pairing.guidance());
        }).toList();
    }

    private static ReserveReplacementRule.@Nullable Evidence findEvidence(MatchRecord matchRecord, String code) {
        for (var source : matchRecord.restrictions()) {
            var rule = source.rule();
            if (rule.codes().contains(code) && rule.validated() && !rule.evidenceClauseIds().isEmpty()) {
                return new ReserveReplacementRule.Evidence(source.restrictionId(), rule.evidenceClauseIds(),
                    rule.conflict());
            }
        }
        return null;
    }

    private static SameNoticeDateRule.@Nullable Evidence findSameNoticeEvidence(MatchRecord matchRecord,
        String code) {
        for (var source : matchRecord.restrictions()) {
            var rule = source.rule();
            if (rule.codes().contains(code) && rule.validated() && !rule.evidenceClauseIds().isEmpty()) {
                return new SameNoticeDateRule.Evidence(source.restrictionId(), rule.evidenceClauseIds(),
                    rule.conflict());
            }
        }
        return null;
    }

    private List<RestrictionMatch> matchRestrictions(List<MatchRecord> records, @Nullable String target) {
        LocalDate today = LocalDate.now(clock);
        List<RestrictionMatch> results = new ArrayList<>();
        for (MatchRecord matchRecord : records) {
            for (var source : matchRecord.restrictions()) {
                var rule = source.rule();
                var products = rule.productKeys().isEmpty() ? List.of(matchRecord.record().productKey())
                    : rule.productKeys();
                String product = target == null ? products.getFirst() : target;
                for (var guidance : MultipleApplicationRule.review(matchRecord.record(), matchRecord.procedure(),
                    rule, product, today)) {
                    results.add(new RestrictionMatch(matchRecord.applicationId(), matchRecord.sourceVersionId(),
                        matchRecord.ruleRevision(), source.restrictionId(), products, guidance));
                }
            }
        }
        return List.copyOf(results);
    }

    /**
     * 대조 결과 한 건: 기록 하나에 제한 조항 하나가 걸려 붙는 안내. HTTP DTO가 아닌 공통 결과이며, 원문 조회에 필요한 기존
     * 공고 버전과 외부 조항 ID를 보존한다.
     */
    public record RestrictionMatch(long applicationId, String sourceVersionId, int ruleRevision,
        String restrictionId, List<String> productKeys, MultipleApplicationRule.Guidance guidance) { }
}
