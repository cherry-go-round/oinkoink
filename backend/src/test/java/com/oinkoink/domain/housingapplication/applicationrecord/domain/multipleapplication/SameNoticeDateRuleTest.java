package com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Record;

class SameNoticeDateRuleTest {
    @Test
    void pairsSameProductAndConfirmedNoticeDateWhenEitherNoticeHasEvidence() {
        var record = candidate(1, "N-A", ApplicationStatus.SUBMITTED, evidence("DR-A", false));
        var other = candidate(2, "N-B", ApplicationStatus.SUBMITTED, null);

        assertThat(SameNoticeDateRule.pair(List.of(record, other))).singleElement().satisfies(pairing -> {
            assertThat(pairing.applicationId()).isEqualTo(1);
            assertThat(pairing.guidance().sourceNoticeId()).isEqualTo("N-A");
            assertThat(pairing.guidance().recordNoticeId()).isEqualTo("N-A");
            assertThat(pairing.guidance().recordNoticeDate()).isEqualTo(LocalDate.of(2026, 10, 2));
        });
    }

    @Test
    void doesNotPairUnknownDateDifferentProductOrClosedRecord() {
        var unknownDate = candidate(1, "N-A", ApplicationStatus.SUBMITTED, evidence("DR-A", false), false);
        var differentProduct = candidate(2, "N-B", ApplicationStatus.SUBMITTED, null);
        var closed = candidate(3, "N-C", ApplicationStatus.CONTRACTED, evidence("DR-C", false));

        assertThat(SameNoticeDateRule.pair(List.of(unknownDate, differentProduct, closed))).isEmpty();
    }

    @Test
    void conflictUsesPossibleRestrictionWording() {
        var record = candidate(1, "N-A", ApplicationStatus.SUBMITTED, evidence("DR-A", true));
        var other = candidate(2, "N-B", ApplicationStatus.SUBMITTED, null);

        assertThat(SameNoticeDateRule.pair(List.of(record, other))).singleElement()
            .extracting(pairing -> pairing.guidance().wording())
            .isEqualTo(MultipleApplicationRule.Wording.MAY_BE_RESTRICTED);
    }

    private static SameNoticeDateRule.Candidate candidate(long id, String noticeId, ApplicationStatus status,
        SameNoticeDateRule.@org.jspecify.annotations.Nullable Evidence evidence) {
        return candidate(id, noticeId, status, evidence, true);
    }

    private static SameNoticeDateRule.Candidate candidate(long id, String noticeId, ApplicationStatus status,
        SameNoticeDateRule.@org.jspecify.annotations.Nullable Evidence evidence, boolean confirmed) {
        var record = new Record(noticeId, noticeId, "LH:YOUTH", status, false, null, true);
        return new SameNoticeDateRule.Candidate(id, record,
            new SameNoticeDateRule.Facts(confirmed ? LocalDate.of(2026, 10, 2) : null, confirmed), evidence);
    }

    private static SameNoticeDateRule.Evidence evidence(String id, boolean conflict) {
        return new SameNoticeDateRule.Evidence(id, List.of("clause-" + id), conflict);
    }
}
