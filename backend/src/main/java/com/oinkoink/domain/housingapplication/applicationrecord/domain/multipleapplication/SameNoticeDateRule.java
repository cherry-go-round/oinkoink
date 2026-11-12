package com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Guidance;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Record;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;

/** 같은 상품·공고일 제한을 서로 다른 공고의 신청 기록과 대조한다. */
public final class SameNoticeDateRule {
    private static final String CODE = "SAME_NOTICE_DATE";

    private SameNoticeDateRule() {
    }

    public record Candidate(long applicationId, Record record, Facts facts, @Nullable Evidence evidence) { }

    public record Facts(@Nullable LocalDate noticeDate, boolean noticeDateConfirmed) { }

    public record Evidence(String restrictionId, List<String> clauseIds, boolean conflict) { }

    public record Pairing(long applicationId, long evidenceApplicationId, String restrictionId, Guidance guidance) { }

    /** 카드·상세 모두에서 같은 제한을 한 건씩만 반환한다. */
    public static List<Pairing> pair(List<Candidate> candidates) {
        List<Pairing> results = new ArrayList<>();
        for (int firstIndex = 0; firstIndex < candidates.size(); firstIndex++) {
            Candidate first = candidates.get(firstIndex);
            for (int secondIndex = firstIndex + 1; secondIndex < candidates.size(); secondIndex++) {
                Candidate second = candidates.get(secondIndex);
                Evidence evidence = first.evidence() != null ? first.evidence() : second.evidence();
                if (evidence != null && isPair(first, second)) {
                    results.add(toPairing(first, second, evidence));
                }
            }
        }
        return List.copyOf(results);
    }

    /** 상세 공고와 기존 기록을 대조한다. 신규 공고의 조항만 있어도 결과를 만들 수 있다. */
    public static List<Pairing> pair(List<Candidate> records, Candidate target) {
        List<Pairing> results = new ArrayList<>();
        for (Candidate record : records) {
            if (!isPair(record, target)) {
                continue;
            }
            Evidence evidence = record.evidence() != null ? record.evidence() : target.evidence();
            if (evidence != null) {
                results.add(toPairing(record, target, evidence));
            }
        }
        return List.copyOf(results);
    }

    private static boolean isPair(Candidate first, Candidate second) {
        return first.applicationId() != second.applicationId()
            && first.record().noticeId() != null && second.record().noticeId() != null
            && !Objects.equals(first.record().noticeId(), second.record().noticeId())
            && Objects.equals(first.record().productKey(), second.record().productKey())
            && first.facts().noticeDateConfirmed() && second.facts().noticeDateConfirmed()
            && Objects.equals(first.facts().noticeDate(), second.facts().noticeDate())
            && isEligible(first) && isEligible(second);
    }

    private static boolean isEligible(Candidate candidate) {
        Record record = candidate.record();
        return !record.completed() && record.terminationReason() == null
            && record.status() != ApplicationStatus.CONTRACTED;
    }

    private static Pairing toPairing(Candidate record, Candidate counterpart, Evidence evidence) {
        Record value = record.record();
        Candidate evidenceOwner = record.evidence() != null ? record : counterpart;
        Wording wording = wording(value, evidence);
        Label label = wording == Wording.STATUS_UNKNOWN ? Label.STATUS_CHECK : Label.CURRENT_RESTRICTION;
        Guidance guidance = new Guidance(CODE, label, wording, ReleaseEvent.APPLICATION_RECORD_END, null,
            evidence.conflict(), Objects.requireNonNull(evidenceOwner.record().noticeId()),
            evidenceOwner.record().title(),
            evidence.clauseIds(), value.noticeId(), value.title(), value.status(),
            record.facts().noticeDate());
        return new Pairing(record.applicationId(), record.applicationId(), evidence.restrictionId(), guidance);
    }

    private static Wording wording(Record record, Evidence evidence) {
        if (record.status() == ApplicationStatus.UNKNOWN) {
            return Wording.STATUS_UNKNOWN;
        }
        return evidence.conflict() ? Wording.MAY_BE_RESTRICTED : Wording.RESTRICTED;
    }
}
