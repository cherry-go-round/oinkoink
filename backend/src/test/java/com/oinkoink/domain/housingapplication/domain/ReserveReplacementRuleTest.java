package com.oinkoink.domain.housingapplication.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule.Record;
import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule.Wording;
import com.oinkoink.domain.housingapplication.domain.ReserveReplacementRule.Candidate;
import com.oinkoink.domain.housingapplication.domain.ReserveReplacementRule.Evidence;
import com.oinkoink.domain.housingapplication.domain.ReserveReplacementRule.Facts;
import com.oinkoink.domain.housingapplication.domain.ReserveReplacementRule.Pairing;

/** 312: 같은 법정 유형의 예비입주자 기록 두 건을 짝지어 먼저 나온 공고의 카드에 지위 교체 가능성을 안내한다. */
class ReserveReplacementRuleTest {
    private static final LocalDate D1 = LocalDate.of(2026, 3, 1);
    private static final LocalDate D2 = LocalDate.of(2026, 4, 1);
    private static final LocalDate D3 = LocalDate.of(2026, 5, 1);

    @Test
    @DisplayName("공고일이 다르면 빠른 쪽 카드에만 지위가 없어졌을 수 있다고 안내한다")
    void earlierNoticeDateGetsMayBeReplaced() {
        var older = candidate(1, "N-A", facts("NATIONAL", D1, D1, D1), true);
        var newer = candidate(2, "N-B", facts("NATIONAL", D2, D1, D1), false);

        assertThat(ReserveReplacementRule.pair(List.of(older, newer))).singleElement().satisfies(result -> {
            assertThat(result.applicationId()).isEqualTo(1);
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_MAY_BE_REPLACED);
            assertThat(result.guidance().label()).isEqualTo(Label.STATUS_CHECK);
            assertThat(result.guidance().restrictionCode()).isEqualTo("RESERVE_REPLACED");
            assertThat(result.guidance().releaseEvent()).isEqualTo(ReleaseEvent.STATUS_END);
            assertThat(result.guidance().releaseDate()).isNull();
            assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-B");
            assertThat(result.guidance().counterpartNoticeName()).isEqualTo("공고 N-B");
        });
    }

    @Test
    @DisplayName("공고일이 같으면 접수 시작일이, 그것도 같으면 발표일이 빠른 쪽에 안내한다")
    void laterStagesDecideWhenEarlierDatesAreEqual() {
        var byApply = ReserveReplacementRule.pair(List.of(
            candidate(1, "N-A", facts("HAPPY", D1, D1, D3), false),
            candidate(2, "N-B", facts("HAPPY", D1, D2, D1), true)));
        var byAnnounce = ReserveReplacementRule.pair(List.of(
            candidate(1, "N-A", facts("HAPPY", D1, D2, D3), true),
            candidate(2, "N-B", facts("HAPPY", D1, D2, D2), false)));

        assertThat(byApply).singleElement().extracting(Pairing::applicationId).isEqualTo(1L);
        assertThat(byAnnounce).singleElement().extracting(Pairing::applicationId).isEqualTo(2L);
    }

    @Test
    @DisplayName("앞 단계 날짜가 다르면 뒤 단계 날짜가 불확실해도 앞 단계로 정한다")
    void decidedStageIgnoresLaterUncertainty() {
        var older = candidate(1, "N-A", facts("PERMANENT", D1, null, null), true);
        var newer = candidate(2, "N-B", facts("PERMANENT", D2, null, null), false);

        assertThat(ReserveReplacementRule.pair(List.of(older, newer))).singleElement()
            .satisfies(result -> assertThat(result.applicationId()).isEqualTo(1));
    }

    @Test
    @DisplayName("세 날짜가 모두 같으면 양쪽 카드에 둘 중 하나 문형을 쓴다")
    void identicalDatesGiveOneOfTwoOnBothCards() {
        var first = candidate(1, "N-A", facts("INTEGRATED", D1, D2, D3), true);
        var second = candidate(2, "N-B", facts("INTEGRATED", D1, D2, D3), false);

        var results = ReserveReplacementRule.pair(List.of(first, second));

        assertThat(results).hasSize(2).allSatisfy(result ->
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_ONE_OF_TWO));
        assertThat(results).extracting(Pairing::applicationId).containsExactlyInAnyOrder(1L, 2L);
    }

    @Test
    @DisplayName("공고일이 없거나 확인 필요이거나 일정이 불확실하면 양쪽에 둘 중 하나 문형을 쓴다")
    void uncertainComparisonDateGivesOneOfTwo() {
        var unconfirmed = new Facts("NATIONAL", D1, false, D1, D1);
        var noDate = new Facts("NATIONAL", null, false, D1, D1);
        var scheduleUnknown = new Facts("NATIONAL", D1, true, null, D1);
        var certain = facts("NATIONAL", D2, D2, D2);

        for (var uncertain : List.of(unconfirmed, noDate, scheduleUnknown)) {
            var left = candidate(1, "N-A", uncertain, true);
            var right = candidate(2, "N-B", uncertain == scheduleUnknown ? facts("NATIONAL", D1, D2, D2) : certain,
                false);
            assertThat(ReserveReplacementRule.pair(List.of(left, right))).hasSize(2)
                .allSatisfy(result -> assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_ONE_OF_TWO));
        }
    }

    @Test
    @DisplayName("기관이 달라도 법정 유형이 같으면 짝짓는다")
    void agencyIsIgnored() {
        var lh = candidate(1, "LH-1", facts("NATIONAL", D1, D1, D1), true);
        var sh = candidate(2, "SH-1", facts("NATIONAL", D2, D1, D1), false);

        assertThat(ReserveReplacementRule.pair(List.of(lh, sh))).hasSize(1);
    }

    @Test
    @DisplayName("조항이 한쪽에만 있으면 안내하고 근거는 그 조항이다. 양쪽 모두 없으면 안내하지 않는다")
    void needsEvidenceOnAtLeastOneSide() {
        var withoutEvidence = candidate(1, "N-A", facts("NATIONAL", D1, D1, D1), false);
        var other = candidate(2, "N-B", facts("NATIONAL", D2, D1, D1), true);

        assertThat(ReserveReplacementRule.pair(List.of(withoutEvidence, other))).singleElement()
            .satisfies(result -> {
                assertThat(result.evidenceApplicationId()).isEqualTo(2);
                assertThat(result.guidance().sourceNoticeId()).isEqualTo("N-B");
                assertThat(result.guidance().evidenceClauseIds()).containsExactly("C-N-B");
            });
        assertThat(ReserveReplacementRule.pair(List.of(withoutEvidence,
            candidate(2, "N-B", facts("NATIONAL", D2, D1, D1), false)))).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"PURCHASE", "SALE_CONVERSION", "LEGACY_PUBLIC", ""})
    @DisplayName("법정 유형이 4종이 아니면 짝짓지 않는다")
    void onlyFourLegalTypesArePaired(String type) {
        assertThat(ReserveReplacementRule.pair(List.of(
            candidate(1, "N-A", facts(type, D1, D1, D1), true),
            candidate(2, "N-B", facts(type, D2, D1, D1), true)))).isEmpty();
    }

    @Test
    @DisplayName("법정 유형이 다르거나 알 수 없으면 짝짓지 않는다")
    void differentOrUnknownLegalTypeIsNotPaired() {
        assertThat(ReserveReplacementRule.pair(List.of(
            candidate(1, "N-A", facts("NATIONAL", D1, D1, D1), true),
            candidate(2, "N-B", facts("HAPPY", D2, D1, D1), true)))).isEmpty();
        assertThat(ReserveReplacementRule.pair(List.of(
            candidate(1, "N-A", facts(null, D1, D1, D1), true),
            candidate(2, "N-B", facts(null, D2, D1, D1), true)))).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"SELECTED", "SUBMITTED", "CONTRACTED", "DOCUMENT_TARGET", "UNKNOWN"})
    @DisplayName("상대가 예비가 아닌 상태(당첨·신청 완료·계약 완료 등)면 짝짓지 않는다")
    void counterpartMustBeReserve(String status) {
        var reserve = candidate(1, "N-A", facts("NATIONAL", D1, D1, D1), true);
        var other = new Candidate(2, record("N-B", ApplicationStatus.valueOf(status), false, null),
            facts("NATIONAL", D2, D1, D1), evidence("N-B"));

        assertThat(ReserveReplacementRule.pair(List.of(reserve, other))).isEmpty();
    }

    @Test
    @DisplayName("종료·완료된 기록과 직접 입력 기록은 짝짓지 않는다")
    void closedAndManualRecordsAreExcluded() {
        var reserve = candidate(1, "N-A", facts("NATIONAL", D1, D1, D1), true);
        var completed = new Candidate(2, record("N-B", ApplicationStatus.RESERVE, true, null),
            facts("NATIONAL", D2, D1, D1), evidence("N-B"));
        var terminated = new Candidate(3, record("N-C", ApplicationStatus.RESERVE, false, "WITHDRAWN"),
            facts("NATIONAL", D2, D1, D1), evidence("N-C"));
        var manual = new Candidate(4, record(null, ApplicationStatus.RESERVE, false, null),
            facts("NATIONAL", D2, D1, D1), evidence("N-D"));

        assertThat(ReserveReplacementRule.pair(List.of(reserve, completed, terminated, manual))).isEmpty();
    }

    @Test
    @DisplayName("예비가 셋이면 앞선 두 카드에 가장 늦은 공고를 한 건씩 안내하고 가장 늦은 카드는 안내하지 않는다")
    void threeReservesPointToLatestNotice() {
        var first = candidate(1, "N-A", facts("NATIONAL", D1, D1, D1), true);
        var second = candidate(2, "N-B", facts("NATIONAL", D2, D1, D1), true);
        var third = candidate(3, "N-C", facts("NATIONAL", D3, D1, D1), true);

        var results = ReserveReplacementRule.pair(List.of(first, third, second));

        assertThat(results).hasSize(2);
        assertThat(results).extracting(Pairing::applicationId).containsExactlyInAnyOrder(1L, 2L);
        assertThat(results).allSatisfy(result -> {
            assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-C");
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_MAY_BE_REPLACED);
        });
    }

    @Test
    @DisplayName("날짜가 같은 가장 늦은 상대는 최근 등록 기록으로 정한다")
    void tiedLatestCounterpartUsesNewestRecord() {
        var first = candidate(1, "N-A", facts("NATIONAL", D1, D1, D1), true);
        var second = candidate(2, "N-B", facts("NATIONAL", D2, D1, D1), true);
        var third = candidate(3, "N-C", facts("NATIONAL", D2, D1, D1), true);

        var forA = ReserveReplacementRule.pair(List.of(first, second, third)).stream()
            .filter(result -> result.applicationId() == 1).toList();

        assertThat(forA).singleElement()
            .satisfies(result -> assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-C"));
    }

    @Test
    @DisplayName("기록이 하나이거나 같은 공고의 기록끼리는 짝짓지 않는다")
    void singleOrSameNoticeIsNotPaired() {
        var first = candidate(1, "N-A", facts("NATIONAL", D1, D1, D1), true);

        assertThat(ReserveReplacementRule.pair(List.of(first))).isEmpty();
        assertThat(ReserveReplacementRule.pair(List.of(first,
            candidate(2, "N-A", facts("NATIONAL", D1, D1, D1), true)))).isEmpty();
    }

    private static Candidate candidate(long id, String noticeId, Facts facts, boolean evidence) {
        return new Candidate(id, record(noticeId, ApplicationStatus.RESERVE, false, null), facts,
            evidence ? evidence(noticeId) : null);
    }

    private static Evidence evidence(String noticeId) {
        return new Evidence("R-" + noticeId, List.of("C-" + noticeId));
    }

    private static Record record(@Nullable String noticeId, ApplicationStatus status, boolean completed,
        @Nullable String termination) {
        return new Record(noticeId, "공고 " + noticeId, "LH:NATIONAL", status, completed, termination, false);
    }

    private static Facts facts(@Nullable String legalType, LocalDate notice, LocalDate apply, LocalDate announce) {
        return new Facts(legalType, notice, true, apply, announce);
    }
}
