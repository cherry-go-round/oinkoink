package com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.FutureReserveImpact;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Guidance;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Record;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;

/**
 * DUP-05. 같은 법정 유형의 예비입주자 기록 두 건을 짝지어, 먼저 나온 공고의 기록에 예비 지위가 없어졌을 수 있다고 안내한다.
 * 기록 한 건씩 보는 {@link MultipleApplicationRule#review}와 달리 기록 사이의 관계를 보며, 기록·기관 신청 상태를 변경하지 않는다.
 */
public final class ReserveReplacementRule {
    private static final String CODE = "RESERVE_REPLACED";
    private static final Set<String> LEGAL_TYPES = Set.of("NATIONAL", "PERMANENT", "HAPPY", "INTEGRATED");

    private ReserveReplacementRule() {
    }

    /** 짝짓기에 쓰는 공고의 사실. 날짜는 확정된 값만 넣고, 불확실하면 null(공고일은 확정도가 별도)이다. */
    public record Facts(@Nullable String legalType, @Nullable LocalDate noticeDate, boolean noticeDateConfirmed,
        @Nullable LocalDate applyStart, @Nullable LocalDate winnerAnnounce) { }

    /** 검증을 통과하고 근거가 있는 RESERVE_REPLACED 조항. 범위 비교(compare_basis)는 조건이 아니다. */
    public record Evidence(String restrictionId, List<String> clauseIds, boolean conflict) {
        public Evidence(String restrictionId, List<String> clauseIds) {
            this(restrictionId, clauseIds, false);
        }
    }

    /** 건설형 4종(국민·영구·행복·통합공공)인지. 상품 표시명이 아니라 법정 유형으로만 판단한다. 380도 같은 기준을 쓴다. */
    static boolean isConstructionType(@Nullable String legalType) {
        return legalType != null && LEGAL_TYPES.contains(legalType);
    }

    public record Candidate(long applicationId, Record record, Facts facts, @Nullable Evidence evidence) { }

    /** evidenceApplicationId는 근거 조항을 가진 기록이다. 안내를 붙일 기록(applicationId)과 다를 수 있다. */
    public record Pairing(long applicationId, long evidenceApplicationId, String restrictionId, Guidance guidance) { }

    private enum Order { FIRST_EARLIER, SECOND_EARLIER, UNDECIDED }

    /** 기록마다 안내는 최대 한 건이며 상대는 짝지어진 공고 중 가장 늦은 공고다. */
    public static List<Pairing> pair(List<Candidate> candidates) {
        List<Candidate> reserves = candidates.stream().filter(ReserveReplacementRule::isCandidate).toList();
        List<Pairing> results = new ArrayList<>();
        for (Candidate reserve : reserves) {
            counterpartFor(reserve, reserves).ifPresent(results::add);
        }
        return List.copyOf(results);
    }

    /** 각 기존 기록과 대상 공고만 비교해 쌍당 최대 한 건의 조건부 미래 안내를 반환한다. */
    public static List<Pairing> pair(List<Candidate> candidates, Candidate target) {
        if (!isCandidate(target)) {
            return List.of();
        }
        List<Pairing> results = new ArrayList<>();
        for (Candidate record : candidates) {
            if (isCandidate(record) && isPair(record, target)) {
                results.add(toFuturePairing(record, target));
            }
        }
        return List.copyOf(results);
    }

    private static Optional<Pairing> counterpartFor(Candidate reserve, List<Candidate> reserves) {
        Candidate latest = null;
        Order latestOrder = null;
        for (Candidate other : reserves) {
            if (!isPair(reserve, other)) {
                continue;
            }
            Order order = compare(reserve.facts(), other.facts());
            if (order == Order.SECOND_EARLIER) {
                continue;
            }
            if (latest == null || isLater(other, latest)) {
                latest = other;
                latestOrder = order;
            }
        }
        if (latest == null) {
            return Optional.empty();
        }
        return Optional.of(toPairing(reserve, latest, Objects.requireNonNull(latestOrder)));
    }

    /** 380도 안내 대상 예비 기록을 이 기준으로 고른다. */
    static boolean isCandidate(Candidate candidate) {
        Record record = candidate.record();
        return record.noticeId() != null && !record.completed() && record.terminationReason() == null
            && record.status() == ApplicationStatus.RESERVE && isConstructionType(candidate.facts().legalType());
    }

    private static boolean isPair(Candidate reserve, Candidate other) {
        return reserve.applicationId() != other.applicationId()
            && !Objects.equals(reserve.record().noticeId(), other.record().noticeId())
            && Objects.equals(reserve.facts().legalType(), other.facts().legalType())
            && (reserve.evidence() != null || other.evidence() != null);
    }

    /** 공고일 → 접수 시작일 → 발표일 순으로 처음 다른 날짜가 정한다. 비교할 날짜가 불확실하면 거기서 멈추고 정하지 않는다. */
    private static Order compare(Facts first, Facts second) {
        Order byNotice = compareDates(confirmed(first), confirmed(second));
        if (byNotice != null) {
            return byNotice;
        }
        Order byApply = compareDates(first.applyStart(), second.applyStart());
        if (byApply != null) {
            return byApply;
        }
        Order byAnnounce = compareDates(first.winnerAnnounce(), second.winnerAnnounce());
        return byAnnounce == null ? Order.UNDECIDED : byAnnounce;
    }

    /** 다르면 순서, 불확실하면 UNDECIDED, 같으면 null(다음 날짜로 넘어간다). */
    private static @Nullable Order compareDates(@Nullable LocalDate first, @Nullable LocalDate second) {
        if (first == null || second == null) {
            return Order.UNDECIDED;
        }
        int result = first.compareTo(second);
        return result == 0 ? null : result < 0 ? Order.FIRST_EARLIER : Order.SECOND_EARLIER;
    }

    private static @Nullable LocalDate confirmed(Facts facts) {
        return facts.noticeDateConfirmed() ? facts.noticeDate() : null;
    }

    /** 순서를 알 수 없는 쌍은 최근 등록 기록을 더 늦은 것으로 본다. */
    private static boolean isLater(Candidate candidate, Candidate than) {
        Order order = compare(candidate.facts(), than.facts());
        return order == Order.SECOND_EARLIER
            || order == Order.UNDECIDED && candidate.applicationId() > than.applicationId();
    }

    private static Pairing toPairing(Candidate reserve, Candidate counterpart, Order order) {
        Candidate owner = reserve.evidence() != null ? reserve : counterpart;
        Evidence evidence = Objects.requireNonNull(owner.evidence());
        Wording wording = order == Order.UNDECIDED ? Wording.RESERVE_ONE_OF_TWO : Wording.RESERVE_MAY_BE_REPLACED;
        var guidance = new Guidance(CODE, Label.STATUS_CHECK, wording,
            ReleaseEvent.STATUS_END, null, false,
            Objects.requireNonNull(owner.record().noticeId()), owner.record().title(),
            evidence.clauseIds(), counterpart.record().noticeId(), counterpart.record().title());
        return new Pairing(reserve.applicationId(), owner.applicationId(), evidence.restrictionId(), guidance);
    }

    private static Pairing toFuturePairing(Candidate record, Candidate target) {
        Candidate owner = record.evidence() != null ? record : target;
        Evidence evidence = Objects.requireNonNull(owner.evidence());
        Order order = compare(record.facts(), target.facts());
        Candidate affected = order == Order.FIRST_EARLIER ? record : order == Order.SECOND_EARLIER ? target : null;
        Wording wording = affected == null ? Wording.RESERVE_FUTURE_ONE_OF_TWO
            : Wording.RESERVE_FUTURE_MAY_BE_REPLACED;
        Candidate counterpart = owner == record ? target : record;
        var impact = new FutureReserveImpact(affected == null ? null : affected.record().noticeId(),
            affected == null ? null : affected.record().title());
        var guidance = new Guidance(CODE, Label.FUTURE_IMPACT, wording, ReleaseEvent.STATUS_END, null, false,
            Objects.requireNonNull(owner.record().noticeId()), owner.record().title(), evidence.clauseIds(),
            counterpart.record().noticeId(), counterpart.record().title(), null,
            record.record().noticeId(), record.record().title(), null, null, impact);
        return new Pairing(record.applicationId(), owner.applicationId(), evidence.restrictionId(), guidance);
    }
}
