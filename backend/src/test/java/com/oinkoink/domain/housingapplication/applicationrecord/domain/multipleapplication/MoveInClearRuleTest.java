package com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Record;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.ReserveReplacementRule.Candidate;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.ReserveReplacementRule.Evidence;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.ReserveReplacementRule.Facts;

/** 380: 건설형 4종 중 한 곳의 당첨·계약 완료 기록이 다른 4종 예비 카드에 입주 시 대기명부 제외 가능성을 안내한다. */
class MoveInClearRuleTest {
    @Test
    @DisplayName("당첨 기록이 있으면 다른 공고의 예비 카드에 입주하면 빠진다고 안내한다")
    void selectedRecordGuidesReserveCard() {
        var card = card(1, "N-A", "NATIONAL", true);
        var signal = signal(2, "N-B", "NATIONAL", ApplicationStatus.SELECTED, false, null, false);

        assertThat(MoveInClearRule.pair(List.of(card), List.of(signal))).singleElement().satisfies(result -> {
            assertThat(result.applicationId()).isEqualTo(1);
            assertThat(result.restrictionId()).isEqualTo("R-N-A");
            assertThat(result.guidance().restrictionCode()).isEqualTo("MOVE_IN_CLEAR");
            assertThat(result.guidance().label()).isEqualTo(Label.STATUS_CHECK);
            assertThat(result.guidance().wording()).isEqualTo(Wording.MOVE_IN_WILL_CLEAR);
            assertThat(result.guidance().releaseEvent()).isEqualTo(ReleaseEvent.STATUS_END);
            assertThat(result.guidance().releaseDate()).isNull();
            assertThat(result.guidance().sourceNoticeId()).isEqualTo("N-A");
            assertThat(result.guidance().evidenceClauseIds()).containsExactly("C-N-A");
            assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-B");
            assertThat(result.guidance().counterpartNoticeName()).isEqualTo("공고 N-B");
            assertThat(result.guidance().counterpartStatus()).isEqualTo(ApplicationStatus.SELECTED);
        });
    }

    @Test
    @DisplayName("계약 완료 기록은 진행 중이든 종료 목록으로 옮겼든 신호다")
    void contractedRecordIsSignalEvenWhenMovedToClosedList() {
        var card = card(1, "N-A", "HAPPY", true);

        assertThat(MoveInClearRule.pair(List.of(card),
            List.of(signal(2, "N-B", "HAPPY", ApplicationStatus.CONTRACTED, false, null, false)))).hasSize(1);
        assertThat(MoveInClearRule.pair(List.of(card),
            List.of(signal(2, "N-B", "HAPPY", ApplicationStatus.CONTRACTED, true, null, false)))).singleElement()
            .satisfies(result -> assertThat(result.guidance().counterpartStatus())
                .isEqualTo(ApplicationStatus.CONTRACTED));
    }

    @ParameterizedTest
    @ValueSource(strings = {"NOT_SELECTED", "WITHDRAWN", "OTHER"})
    @DisplayName("종료 사유가 있는 기록은 신호가 아니다")
    void terminatedRecordIsNotSignal(String reason) {
        var card = card(1, "N-A", "NATIONAL", true);

        assertThat(MoveInClearRule.pair(List.of(card),
            List.of(signal(2, "N-B", "NATIONAL", ApplicationStatus.CONTRACTED, true, reason, false)))).isEmpty();
        assertThat(MoveInClearRule.pair(List.of(card),
            List.of(signal(2, "N-B", "NATIONAL", ApplicationStatus.SELECTED, false, reason, false)))).isEmpty();
    }

    @Test
    @DisplayName("종료 목록으로 옮긴 당첨 기록은 신호가 아니다")
    void completedSelectedRecordIsNotSignal() {
        var card = card(1, "N-A", "NATIONAL", true);

        assertThat(MoveInClearRule.pair(List.of(card),
            List.of(signal(2, "N-B", "NATIONAL", ApplicationStatus.SELECTED, true, null, false)))).isEmpty();
    }

    @ParameterizedTest
    @EnumSource(value = ApplicationStatus.class,
        names = {"UNKNOWN", "SUBMITTED", "DOCUMENT_TARGET", "RESERVE", "HOUSING_SELECTED"})
    @DisplayName("당첨·계약 완료가 아닌 상태는 신호가 아니다")
    void otherStatusIsNotSignal(ApplicationStatus status) {
        var card = card(1, "N-A", "NATIONAL", true);

        assertThat(MoveInClearRule.pair(List.of(card),
            List.of(signal(2, "N-B", "NATIONAL", status, false, null, false)))).isEmpty();
    }

    @Test
    @DisplayName("양쪽이 4종이면 법정 유형이 달라도 안내한다")
    void differentLegalTypesInsideFourAreGuided() {
        var card = card(1, "N-A", "NATIONAL", true);
        var signal = signal(2, "N-B", "INTEGRATED", ApplicationStatus.SELECTED, false, null, false);

        assertThat(MoveInClearRule.pair(List.of(card), List.of(signal))).hasSize(1);
    }

    @ParameterizedTest
    @ValueSource(strings = {"PURCHASE", "JEONSE", "TEN_YEAR"})
    @DisplayName("4종 밖의 법정 유형은 카드와 신호 양쪽에서 제외한다")
    void legalTypeOutsideFourIsExcluded(String outside) {
        var inside = card(1, "N-A", "NATIONAL", true);
        var outsideCard = card(1, "N-A", outside, true);
        var insideSignal = signal(2, "N-B", "NATIONAL", ApplicationStatus.SELECTED, false, null, false);
        var outsideSignal = signal(2, "N-B", outside, ApplicationStatus.SELECTED, false, null, false);

        assertThat(MoveInClearRule.pair(List.of(inside), List.of(outsideSignal))).isEmpty();
        assertThat(MoveInClearRule.pair(List.of(outsideCard), List.of(insideSignal))).isEmpty();
    }

    @Test
    @DisplayName("법정 유형을 모르면 상품 이름이 비슷해도 안내하지 않는다")
    void unknownLegalTypeIsExcluded() {
        var card = card(1, "N-A", null, true);
        var signal = signal(2, "N-B", null, ApplicationStatus.SELECTED, false, null, false);

        assertThat(MoveInClearRule.pair(List.of(card), List.of(signal))).isEmpty();
    }

    @Test
    @DisplayName("조항이 한쪽 공고에만 있어도 안내하고 근거는 있는 쪽의 것이다")
    void clauseOnEitherNoticeIsEnough() {
        var cardWithout = card(1, "N-A", "NATIONAL", false);
        var signalWith = signal(2, "N-B", "NATIONAL", ApplicationStatus.SELECTED, false, null, true);

        assertThat(MoveInClearRule.pair(List.of(cardWithout), List.of(signalWith))).singleElement()
            .satisfies(result -> {
                assertThat(result.applicationId()).isEqualTo(1);
                assertThat(result.evidenceApplicationId()).isEqualTo(2);
                assertThat(result.restrictionId()).isEqualTo("R-N-B");
                assertThat(result.guidance().sourceNoticeId()).isEqualTo("N-B");
            });
    }

    @Test
    @DisplayName("양쪽 공고에 조항이 없으면 안내하지 않는다")
    void noClauseOnEitherNoticeIsNotGuided() {
        var card = card(1, "N-A", "NATIONAL", false);
        var signal = signal(2, "N-B", "NATIONAL", ApplicationStatus.SELECTED, false, null, false);

        assertThat(MoveInClearRule.pair(List.of(card), List.of(signal))).isEmpty();
    }

    @Test
    @DisplayName("양쪽에 조항이 있으면 카드 자신의 공고 조항을 근거로 쓴다")
    void cardNoticeClauseWinsWhenBothHaveClause() {
        var card = card(1, "N-A", "NATIONAL", true);
        var signal = signal(2, "N-B", "NATIONAL", ApplicationStatus.SELECTED, false, null, true);

        assertThat(MoveInClearRule.pair(List.of(card), List.of(signal))).singleElement()
            .satisfies(result -> assertThat(result.restrictionId()).isEqualTo("R-N-A"));
    }

    @Test
    @DisplayName("원문 충돌이 있는 조항이 근거이면 가능성 문형을 쓴다")
    void conflictingClauseUsesMayWording() {
        var card = new Candidate(1, record("N-A", ApplicationStatus.RESERVE, false, null), facts("NATIONAL"),
            new Evidence("R-N-A", List.of("C-N-A"), true));
        var signal = signal(2, "N-B", "NATIONAL", ApplicationStatus.SELECTED, false, null, false);

        assertThat(MoveInClearRule.pair(List.of(card), List.of(signal))).singleElement()
            .satisfies(result -> assertThat(result.guidance().wording()).isEqualTo(Wording.MOVE_IN_MAY_CLEAR));
    }

    @Test
    @DisplayName("카드가 예비가 아니거나 종료됐거나 직접 입력이면 안내하지 않는다")
    void onlyActiveLinkedReserveRecordIsCard() {
        var signal = signal(9, "N-B", "NATIONAL", ApplicationStatus.SELECTED, false, null, true);

        assertThat(MoveInClearRule.pair(List.of(
            new Candidate(1, record("N-A", ApplicationStatus.SUBMITTED, false, null), facts("NATIONAL"),
                evidence("N-A")),
            new Candidate(2, record("N-C", ApplicationStatus.RESERVE, true, null), facts("NATIONAL"), evidence("N-C")),
            new Candidate(3, record("N-D", ApplicationStatus.RESERVE, false, "WITHDRAWN"), facts("NATIONAL"),
                evidence("N-D")),
            new Candidate(4, record(null, ApplicationStatus.RESERVE, false, null), facts("NATIONAL"), null)),
            List.of(signal))).isEmpty();
    }

    @Test
    @DisplayName("직접 입력 기록은 신호가 아니다")
    void manualRecordIsNotSignal() {
        var card = card(1, "N-A", "NATIONAL", true);
        var manual = new Candidate(2, record(null, ApplicationStatus.SELECTED, false, null), facts("NATIONAL"), null);

        assertThat(MoveInClearRule.pair(List.of(card), List.of(manual))).isEmpty();
    }

    @Test
    @DisplayName("같은 공고의 기록끼리는 안내하지 않는다")
    void sameNoticeIsNotPaired() {
        var card = card(1, "N-A", "NATIONAL", true);
        var signal = signal(2, "N-A", "NATIONAL", ApplicationStatus.SELECTED, false, null, true);

        assertThat(MoveInClearRule.pair(List.of(card), List.of(signal))).isEmpty();
    }

    @Test
    @DisplayName("기관이 달라도 안내한다")
    void agencyIsNotCompared() {
        var card = new Candidate(1, new Record("N-A", "LH 공고", "LH:NATIONAL", ApplicationStatus.RESERVE, false, null,
            false), facts("NATIONAL"), evidence("N-A"));
        var signal = new Candidate(2, new Record("N-B", "SH 공고", "SH:NATIONAL", ApplicationStatus.SELECTED, false,
            null, false), facts("NATIONAL"), null);

        assertThat(MoveInClearRule.pair(List.of(card), List.of(signal))).hasSize(1);
    }

    @Test
    @DisplayName("신호가 둘 이상이면 카드에 한 건만 만들고 계약 완료가 먼저, 같으면 최근 등록이다")
    void oneGuidancePerCardPrefersContractedThenNewest() {
        var card = card(1, "N-A", "NATIONAL", true);
        var selectedNewest = signal(5, "N-C", "NATIONAL", ApplicationStatus.SELECTED, false, null, false);
        var contractedOld = signal(3, "N-B", "NATIONAL", ApplicationStatus.CONTRACTED, false, null, false);
        var contractedNew = signal(4, "N-D", "NATIONAL", ApplicationStatus.CONTRACTED, true, null, false);

        var results = MoveInClearRule.pair(List.of(card), List.of(selectedNewest, contractedOld, contractedNew));

        assertThat(results).singleElement().satisfies(result -> {
            assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-D");
            assertThat(result.guidance().counterpartStatus()).isEqualTo(ApplicationStatus.CONTRACTED);
        });
    }

    @Test
    @DisplayName("예비 카드가 여럿이면 각각 한 건씩 안내한다")
    void eachReserveCardGetsOneGuidance() {
        var first = card(1, "N-A", "NATIONAL", true);
        var second = card(2, "N-C", "HAPPY", true);
        var signal = signal(3, "N-B", "PERMANENT", ApplicationStatus.SELECTED, false, null, false);

        assertThat(MoveInClearRule.pair(List.of(first, second), List.of(signal)))
            .extracting(ReserveReplacementRule.Pairing::applicationId).containsExactlyInAnyOrder(1L, 2L);
    }

    @Test
    @DisplayName("카드나 신호가 없으면 결과가 없다")
    void emptyInputGivesNothing() {
        assertThat(MoveInClearRule.pair(List.of(), List.of())).isEmpty();
        assertThat(MoveInClearRule.pair(List.of(card(1, "N-A", "NATIONAL", true)), List.of())).isEmpty();
    }

    private static Candidate card(long id, String noticeId, @Nullable String legalType, boolean evidence) {
        return new Candidate(id, record(noticeId, ApplicationStatus.RESERVE, false, null), facts(legalType),
            evidence ? evidence(noticeId) : null);
    }

    private static Candidate signal(long id, String noticeId, @Nullable String legalType, ApplicationStatus status,
        boolean completed, @Nullable String termination, boolean evidence) {
        return new Candidate(id, record(noticeId, status, completed, termination), facts(legalType),
            evidence ? evidence(noticeId) : null);
    }

    private static Evidence evidence(String noticeId) {
        return new Evidence("R-" + noticeId, List.of("C-" + noticeId));
    }

    private static Record record(@Nullable String noticeId, ApplicationStatus status, boolean completed,
        @Nullable String termination) {
        return new Record(noticeId, "공고 " + noticeId, "LH:NATIONAL", status, completed, termination, false);
    }

    private static Facts facts(@Nullable String legalType) {
        return new Facts(legalType, null, false, null, null);
    }
}
