package com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication;

import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Guidance;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Record;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.ReserveReplacementRule.Candidate;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.ReserveReplacementRule.Evidence;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.ReserveReplacementRule.Pairing;

/**
 * DUP-05 확장(MOVE_IN_CLEAR). 건설형 4종 중 한 곳에 당첨·계약 완료한 기록이 있으면, 다른 건설형 4종 공고의 예비 기록에
 * 입주 시 대기명부에서 빠질 수 있다고 안내한다. 당첨·계약 완료는 입주 영향을 확인하라는 신호일 뿐 실제 입주나 예비 지위
 * 소멸을 확정하지 않으며, 기록·기관 신청 상태를 변경하지 않는다. 후보·근거 구조는 {@link ReserveReplacementRule}을 재사용한다.
 */
public final class MoveInClearRule {
    private static final String CODE = "MOVE_IN_CLEAR";

    /** 계약 완료가 당첨보다 입주에 가깝다. 같은 상태면 최근 등록 기록을 쓴다. */
    private static final Comparator<Candidate> STRONGEST_SIGNAL = Comparator
        .comparing((Candidate signal) -> signal.record().status() == ApplicationStatus.CONTRACTED)
        .thenComparingLong(Candidate::applicationId);

    private MoveInClearRule() {
    }

    /**
     * 예비 기록마다 안내는 최대 한 건이다. 법정 유형이 같을 필요는 없고 기관·비교 범위는 보지 않는다.
     *
     * @param records 요청한 진행 중 기록(안내 대상은 예비 상태만 쓴다)
     * @param signals 본인의 당첨·계약 완료 기록. 종료 목록으로 옮긴 계약 완료 기록도 포함할 수 있다
     */
    public static List<Pairing> pair(List<Candidate> records, List<Candidate> signals) {
        List<Candidate> validSignals = signals.stream().filter(MoveInClearRule::isSignal).toList();
        return records.stream().filter(ReserveReplacementRule::isCandidate)
            .map(reserve -> guide(reserve, validSignals)).flatMap(Optional::stream).toList();
    }

    /** 당첨은 진행 중일 때만, 계약 완료는 종료 목록으로 옮겼어도 신호다. 사유가 있는 종료는 신호가 아니다. */
    private static boolean isSignal(Candidate candidate) {
        Record record = candidate.record();
        boolean statusIsSignal = record.status() == ApplicationStatus.SELECTED
            && !record.completed() || record.status() == ApplicationStatus.CONTRACTED;
        return record.noticeId() != null && record.terminationReason() == null && statusIsSignal
            && ReserveReplacementRule.isConstructionType(candidate.facts().legalType());
    }

    private static Optional<Pairing> guide(Candidate reserve, List<Candidate> signals) {
        return signals.stream()
            .filter(signal -> !Objects.equals(signal.record().noticeId(), reserve.record().noticeId()))
            .filter(signal -> reserve.evidence() != null || signal.evidence() != null)
            .max(STRONGEST_SIGNAL)
            .map(signal -> toPairing(reserve, signal));
    }

    private static Pairing toPairing(Candidate reserve, Candidate signal) {
        Candidate owner = reserve.evidence() != null ? reserve : signal;
        Evidence evidence = Objects.requireNonNull(owner.evidence());
        Wording wording = evidence.conflict() ? Wording.MOVE_IN_MAY_CLEAR : Wording.MOVE_IN_WILL_CLEAR;
        var guidance = new Guidance(CODE, Label.STATUS_CHECK, wording, ReleaseEvent.STATUS_END, null, false,
            Objects.requireNonNull(owner.record().noticeId()), owner.record().title(), evidence.clauseIds(),
            signal.record().noticeId(), signal.record().title(), signal.record().status());
        return new Pairing(reserve.applicationId(), owner.applicationId(), evidence.restrictionId(), guidance);
    }
}
