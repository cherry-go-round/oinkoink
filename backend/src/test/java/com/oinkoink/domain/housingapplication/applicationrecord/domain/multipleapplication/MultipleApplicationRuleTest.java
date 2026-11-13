package com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Guidance;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Procedure;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Record;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Restriction;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;

/** DUP-01~04의 수용 기준. 실제 제출일이 없어도 제출 사실은 유효하다(B5). */
class MultipleApplicationRuleTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 1);
    private static final LocalDate ANNOUNCEMENT = LocalDate.of(2026, 12, 14);

    @Test
    @DisplayName("일반 공고의 신청 완료 상태에서는 서류제출 제한을 안내하지 않는다")
    void ordinarySubmittedApplicationDoesNotActivateDocumentRestriction() {
        assertThat(review(record(ApplicationStatus.SUBMITTED, false), restriction("DOC_SUBMITTED"))).isEmpty();
    }

    @Test
    @DisplayName("서류제출 대상은 제출 전 앞으로 영향에서 제출 후 지금 신청 불가로 바뀐다")
    void documentTargetChangesFromFutureImpactToCurrentRestrictionAfterSubmission() {
        var before = review(record(ApplicationStatus.DOCUMENT_TARGET, false), restriction("DOC_SUBMITTED"));
        var after = review(record(ApplicationStatus.DOCUMENT_TARGET, true), restriction("DOC_SUBMITTED"));

        assertThat(before).singleElement().satisfies(result -> {
            assertThat(result.label()).isEqualTo(Label.FUTURE_IMPACT);
            assertThat(result.wording()).isEqualTo(Wording.WILL_RESTRICT);
            assertThat(result.releaseDate()).isEqualTo(ANNOUNCEMENT);
        });
        assertThat(after).singleElement().satisfies(result -> {
            assertThat(result.label()).isEqualTo(Label.CURRENT_RESTRICTION);
            assertThat(result.wording()).isEqualTo(Wording.RESTRICTED);
            assertThat(result.releaseDate()).isEqualTo(ANNOUNCEMENT);
        });
    }

    @Test
    @DisplayName("제출 사실이 없는 서류제출 대상은 앞으로 영향으로 안내한다")
    void removingSubmissionFactRestoresFutureImpact() {
        assertThat(review(record(ApplicationStatus.DOCUMENT_TARGET, false), restriction("DOC_SUBMITTED")))
            .singleElement().extracting(Guidance::label).isEqualTo(Label.FUTURE_IMPACT);
    }

    @Test
    @DisplayName("신청 시 서류가 명시된 공고만 신청 완료부터 제한을 안내한다")
    void onlyConfirmedDocumentsAtApplyActivatesRestrictionFromSubmittedStatus() {
        var submitted = record(ApplicationStatus.SUBMITTED, false);
        assertThat(MultipleApplicationRule.review(submitted, Procedure.DOCS_AT_APPLY,
            restriction("DOC_SUBMITTED"), "LH:YOUTH", TODAY)).singleElement()
            .extracting(Guidance::label).isEqualTo(Label.CURRENT_RESTRICTION);
        for (var procedure : List.of(Procedure.WIN_FIRST, Procedure.UNKNOWN)) {
            assertThat(MultipleApplicationRule.review(submitted, procedure,
                restriction("DOC_SUBMITTED"), "LH:YOUTH", TODAY)).isEmpty();
        }
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @EnumSource(value = ApplicationStatus.class, names = {"RESERVE", "SELECTED"})
    @DisplayName("예비와 당첨은 제출 기록 없이 예비 지위 제한만 안내한다")
    void reserveAndWinnerUseHoldWithoutSubmissionFact(ApplicationStatus status) {
        assertThat(review(record(status, false), restriction("DOC_SUBMITTED", "RESERVE_HOLD")))
            .singleElement().satisfies(result -> {
                assertThat(result.restrictionCode()).isEqualTo("RESERVE_HOLD");
                assertThat(result.releaseEvent()).isEqualTo(ReleaseEvent.STATUS_END);
            });
    }

    @Test
    @DisplayName("계약 완료는 종료 목록 이동 전에도 두 제한을 해제한다")
    void contractCompletionDisablesBothRestrictionsEvenBeforeMovingToClosedList() {
        assertThat(review(record(ApplicationStatus.CONTRACTED, true),
            restriction("DOC_SUBMITTED", "RESERVE_HOLD"))).isEmpty();
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @ValueSource(strings = {"NOT_SELECTED", "WITHDRAWN", "OTHER"})
    @DisplayName("미선정 취소·포기 기타 종료 기록은 마지막 진행 상태와 무관하게 제외한다")
    void terminatedRecordsAreExcludedRegardlessOfTheirLastStatus(String reason) {
        var closed = new Record("jeju", "제주 청년매입", "LH:YOUTH",
            ApplicationStatus.DOCUMENT_TARGET, true, reason, true);
        assertThat(review(closed, restriction("DOC_SUBMITTED", "RESERVE_HOLD"))).isEmpty();
    }

    @Test
    @DisplayName("직접 입력 기록은 서류제출 상태가 맞아도 대조하지 않는다")
    void manualRecordIsExcludedEvenWithMatchingStatus() {
        var manual = new Record(null, "직접 입력", "LH:YOUTH",
            ApplicationStatus.DOCUMENT_TARGET, false, null, true);
        assertThat(review(manual, restriction("DOC_SUBMITTED"))).isEmpty();
    }

    @Test
    @DisplayName("상태 모름은 제한을 단정하지 않고 상태 등록을 요청한다")
    void unknownStatusRequestsConfirmationInsteadOfClaimingRestriction() {
        assertThat(review(record(ApplicationStatus.UNKNOWN, false), restriction("DOC_SUBMITTED")))
            .singleElement().satisfies(result -> {
                assertThat(result.label()).isEqualTo(Label.STATUS_CHECK);
                assertThat(result.wording()).isEqualTo(Wording.STATUS_UNKNOWN);
            });
    }

    @Test
    @DisplayName("발표 당일은 제한을 유지하고 다음 날부터 결과 등록을 요청한다")
    void announcementDayKeepsRestrictionAndFollowingDayRequestsResultWithoutHidingIt() {
        var submitted = record(ApplicationStatus.DOCUMENT_TARGET, true);
        assertThat(MultipleApplicationRule.review(submitted, Procedure.DOCS_FIRST,
            restriction("DOC_SUBMITTED"), "LH:YOUTH", ANNOUNCEMENT)).singleElement()
            .extracting(Guidance::label).isEqualTo(Label.CURRENT_RESTRICTION);
        assertThat(MultipleApplicationRule.review(submitted, Procedure.DOCS_FIRST,
            restriction("DOC_SUBMITTED"), "LH:YOUTH", ANNOUNCEMENT.plusDays(1))).singleElement()
            .satisfies(result -> {
                assertThat(result.label()).isEqualTo(Label.STATUS_CHECK);
                assertThat(result.wording()).isEqualTo(Wording.RESULT_CHECK);
                assertThat(result.releaseEvent()).isEqualTo(ReleaseEvent.ANNOUNCEMENT);
            });
    }

    @Test
    @DisplayName("정정된 발표일을 사용하고 이전 날짜의 결과 등록 안내를 표시하지 않는다")
    void correctionUsesNewAnnouncementDate() {
        var corrected = restriction(Set.of("DOC_SUBMITTED"), List.of(), true, false,
            LocalDate.of(2026, 12, 18), null);
        assertThat(MultipleApplicationRule.review(record(ApplicationStatus.DOCUMENT_TARGET, true),
            Procedure.DOCS_FIRST, corrected, "LH:YOUTH", ANNOUNCEMENT.plusDays(1)))
            .singleElement().satisfies(result -> {
                assertThat(result.label()).isEqualTo(Label.CURRENT_RESTRICTION);
                assertThat(result.wording()).isEqualTo(Wording.RESTRICTED);
                assertThat(result.releaseDate()).isEqualTo(LocalDate.of(2026, 12, 18));
            });
    }

    @Test
    @DisplayName("발표일 미확인은 날짜를 만들지 않고 발표 때까지로 안내한다")
    void undatedAnnouncementKeepsRestrictionWithoutInventingDate() {
        var undated = restriction(Set.of("DOC_SUBMITTED"), List.of(), true, false, null, null);
        assertThat(review(record(ApplicationStatus.DOCUMENT_TARGET, true), undated))
            .singleElement().satisfies(result -> {
                assertThat(result.label()).isEqualTo(Label.CURRENT_RESTRICTION);
                assertThat(result.wording()).isEqualTo(Wording.RESTRICTED);
                assertThat(result.releaseEvent()).isEqualTo(ReleaseEvent.ANNOUNCEMENT);
                assertThat(result.releaseDate()).isNull();
            });
    }

    @Test
    @DisplayName("예비 유지기간 경과 후 자동 해제하지 않고 상태 등록을 요청한다")
    void expiredWaitlistRequestsStatusInsteadOfAutomaticallyClearingHold() {
        var hold = restriction(Set.of("RESERVE_HOLD"), List.of(), true, false,
            ANNOUNCEMENT, TODAY.minusDays(1));
        assertThat(review(record(ApplicationStatus.RESERVE, false), hold)).singleElement()
            .satisfies(result -> {
                assertThat(result.label()).isEqualTo(Label.STATUS_CHECK);
                assertThat(result.wording()).isEqualTo(Wording.RESULT_CHECK);
                assertThat(result.releaseEvent()).isEqualTo(ReleaseEvent.STATUS_END);
            });
    }

    @Test
    @DisplayName("원문 상품 목록을 우선하며 목록 밖이나 다른 상품은 제외한다")
    void explicitProductListOverridesSameProductFallback() {
        var listed = restriction(Set.of("DOC_SUBMITTED"), List.of("LH:NEWLYWED"), true, false,
            ANNOUNCEMENT, null);
        var submitted = record(ApplicationStatus.DOCUMENT_TARGET, true);
        assertThat(review(submitted, listed)).isEmpty();
        assertThat(MultipleApplicationRule.review(submitted, Procedure.DOCS_FIRST, listed,
            "LH:NEWLYWED", TODAY)).hasSize(1);
        assertThat(MultipleApplicationRule.review(submitted, Procedure.DOCS_FIRST,
            restriction("DOC_SUBMITTED"), "LH:NATIONAL", TODAY)).isEmpty();
    }

    @Test
    @DisplayName("제한 코드가 없거나 검증에 실패한 조항은 안내하지 않는다")
    void absentOrFailedRestrictionsProduceNoGuidance() {
        var submitted = record(ApplicationStatus.DOCUMENT_TARGET, true);
        assertThat(review(submitted, restriction())).isEmpty();
        assertThat(review(submitted, restriction(Set.of("DOC_SUBMITTED"), List.of(), false, false,
            ANNOUNCEMENT, null))).isEmpty();
    }

    @Test
    @DisplayName("원문 충돌은 가능성으로 안내하고 기존 공고와 근거 조항을 보존한다")
    void conflictNeverProducesDefinitiveProhibitionAndPreservesOriginalEvidence() {
        var conflict = restriction(Set.of("DOC_SUBMITTED"), List.of(), true, true,
            ANNOUNCEMENT, null);
        assertThat(review(record(ApplicationStatus.DOCUMENT_TARGET, true), conflict)).singleElement()
            .satisfies(result -> {
                assertThat(result.wording()).isEqualTo(Wording.MAY_BE_RESTRICTED);
                assertThat(result.sourceNoticeName()).isEqualTo("제주 청년매입");
                assertThat(result.sourceNoticeId()).isEqualTo("jeju");
                assertThat(result.evidenceClauseIds()).containsExactly("D10-001");
            });
    }

    private static Record record(ApplicationStatus status, boolean submitted) {
        return new Record("jeju", "제주 청년매입", "LH:YOUTH", status, false, null, submitted);
    }

    private static Restriction restriction(String... codes) {
        return restriction(Set.of(codes), List.of(), true, false, ANNOUNCEMENT, null);
    }

    private static Restriction restriction(Set<String> codes, List<String> products, boolean validated,
        boolean conflict, @Nullable LocalDate announcement, @Nullable LocalDate waitlistEnd) {
        return new Restriction(codes, products, validated, conflict, announcement, waitlistEnd,
            List.of("D10-001"));
    }

    private static List<MultipleApplicationRule.Guidance> review(Record record, Restriction restriction) {
        return MultipleApplicationRule.review(record, Procedure.DOCS_FIRST, restriction, "LH:YOUTH", TODAY);
    }
}
