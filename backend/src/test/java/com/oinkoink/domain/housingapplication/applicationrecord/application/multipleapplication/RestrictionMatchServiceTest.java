package com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Procedure;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.ReserveReplacementRule;
import com.oinkoink.support.TestClocks;

class RestrictionMatchServiceTest {
    @Test
    @DisplayName("377 공고 상세 정렬에 사용하는 중복 안내 라벨 선언 순서를 유지한다")
    void keepsLabelOrderForNoticeDetail() {
        assertThat(MultipleApplicationRule.Label.values()).containsExactly(
            MultipleApplicationRule.Label.CURRENT_RESTRICTION,
            MultipleApplicationRule.Label.FUTURE_IMPACT,
            MultipleApplicationRule.Label.STATUS_CHECK);
    }

    @Test
    @DisplayName("한국 시간으로 날짜 경과를 판단하고 원문 버전·차수·상품 범위를 전달한다")
    void usesKoreanDateAndPreservesSourceVersionAndScopeForConsumers() {
        var query = mock(RestrictionMatchQueryRepository.class);
        var record = new MultipleApplicationRule.Record("jeju", "제주 청년매입", "youth",
            ApplicationStatus.DOCUMENT_TARGET, false, null, true);
        var restriction = new MultipleApplicationRule.Restriction(Set.of("DOC_SUBMITTED"),
            List.of("youth", "newlywed"), true, false, LocalDate.of(2026, 12, 14), null, List.of("clause"));
        when(query.findRecords(7, Set.of(10L))).thenReturn(List.of(
            new RestrictionMatchQueryRepository.MatchRecord(10, "NV-jeju-2", 3, record, Procedure.DOCS_FIRST,
                List.of(new RestrictionMatchQueryRepository.SourceRestriction("DR-1", restriction)))));
        when(query.findProductKey("gyeonggi")).thenReturn(Optional.of("youth"));
        var clock = TestClocks.fixedAt(Instant.parse("2026-12-14T15:01:00Z"));
        var service = new RestrictionMatchService(query, clock);

        assertThat(service.findForNotice(7, Set.of(10L), "gyeonggi")).singleElement().satisfies(result -> {
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESULT_CHECK);
            assertThat(result.sourceVersionId()).isEqualTo("NV-jeju-2");
            assertThat(result.ruleRevision()).isEqualTo(3);
            assertThat(result.productKeys()).containsExactly("youth", "newlywed");
        });
    }

    @Test
    @DisplayName("카드는 명시된 타 상품 범위를 안내하고 신규 공고의 상품 미확인은 안내하지 않는다")
    void cardGuidanceDoesNotRequireSourceProductToBeInExplicitTargetList() {
        var query = mock(RestrictionMatchQueryRepository.class);
        var record = new MultipleApplicationRule.Record("jeju", "제주 청년매입", "youth",
            ApplicationStatus.DOCUMENT_TARGET, false, null, false);
        var restriction = new MultipleApplicationRule.Restriction(Set.of("DOC_SUBMITTED"),
            List.of("newlywed"), true, false, null, null, List.of("clause"));
        when(query.findRecords(7, Set.of(10L))).thenReturn(List.of(
            new RestrictionMatchQueryRepository.MatchRecord(10, "NV-1", 0, record, Procedure.DOCS_FIRST,
                List.of(new RestrictionMatchQueryRepository.SourceRestriction("DR-1", restriction)))));
        var service = new RestrictionMatchService(query, TestClocks.DEFAULT);
        assertThat(service.findForRecords(7, Set.of(10L))).singleElement()
            .satisfies(result -> assertThat(result.productKeys()).containsExactly("newlywed"));
        assertThat(service.findForNotice(7, Set.of(10L), "unknown")).isEmpty();
    }

    @Test
    @DisplayName("카드 조회는 예비 지위 교체 안내를 합치고 공고 상세 조회는 합치지 않는다")
    void cardReviewAddsReserveReplacementButNoticeReviewDoesNot() {
        var query = mock(RestrictionMatchQueryRepository.class);
        var older = reserveContext(10, "N-A", LocalDate.of(2026, 3, 1), true);
        var newer = reserveContext(11, "N-B", LocalDate.of(2026, 4, 1), false);
        when(query.findRecords(7, Set.of(10L, 11L))).thenReturn(List.of(older, newer));
        when(query.findProductKey("N-C")).thenReturn(Optional.of("LH:NATIONAL"));
        var service = new RestrictionMatchService(query, TestClocks.DEFAULT);

        assertThat(service.findForRecords(7, Set.of(10L, 11L))).singleElement().satisfies(result -> {
            assertThat(result.applicationId()).isEqualTo(10);
            assertThat(result.restrictionId()).isEqualTo("DR-N-A");
            assertThat(result.sourceVersionId()).isEqualTo("NV-N-A");
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_MAY_BE_REPLACED);
            assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-B");
        });
        assertThat(service.findForNotice(7, Set.of(10L, 11L), "N-C")).isEmpty();
    }

    @Test
    @DisplayName("공고 상세는 대상 공고를 예비 후보로 대조하고 대상이 앞서면 기록에 미래 영향 안내를 낸다")
    void noticeReviewAddsReserveReplacementForTargetNotice() {
        var query = mock(RestrictionMatchQueryRepository.class);
        var record = reserveContext(10, "N-A", LocalDate.of(2026, 4, 1), false);
        var target = reserveContext(0, "N-B", LocalDate.of(2026, 5, 1), true);
        when(query.findRecords(7, Set.of(10L))).thenReturn(List.of(record));
        when(query.findNotice("N-B")).thenReturn(Optional.of(target));
        when(query.findReserveRecordsForNotice(7, Set.of(10L))).thenReturn(List.of(record));
        when(query.findReserveNotice("N-B")).thenReturn(Optional.of(target));
        var service = new RestrictionMatchService(query, TestClocks.DEFAULT);

        assertThat(service.findForNotice(7, Set.of(10L), "N-B")).singleElement().satisfies(result -> {
            assertThat(result.applicationId()).isEqualTo(10);
            assertThat(result.guidance().restrictionCode()).isEqualTo("RESERVE_REPLACED");
            assertThat(result.guidance().label()).isEqualTo(MultipleApplicationRule.Label.FUTURE_IMPACT);
            assertThat(result.guidance().sourceNoticeId()).isEqualTo("N-B");
            assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-A");
            assertThat(result.guidance().recordNoticeId()).isEqualTo("N-A");
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_FUTURE_MAY_BE_REPLACED);
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeId()).isEqualTo("N-A");
            assertThat(result.sourceVersionId()).isEqualTo("NV-N-B");
        });
    }

    @Test
    @DisplayName("대상이 먼저 나온 공고이면 대상의 지위가 영향받고 기존 기록 조항을 근거로 쓴다")
    void noticeReviewReturnsAffectedTargetAndPrefersRecordEvidence() {
        var query = mock(RestrictionMatchQueryRepository.class);
        var record = reserveContext(10, "N-A", LocalDate.of(2026, 5, 1), true);
        var target = reserveContext(0, "N-B", LocalDate.of(2026, 4, 1), true);
        when(query.findRecords(7, Set.of(10L))).thenReturn(List.of(record));
        when(query.findNotice("N-B")).thenReturn(Optional.of(target));
        when(query.findReserveRecordsForNotice(7, Set.of(10L))).thenReturn(List.of(record));
        when(query.findReserveNotice("N-B")).thenReturn(Optional.of(target));

        assertThat(new RestrictionMatchService(query, TestClocks.DEFAULT)
            .findForNotice(7, Set.of(10L), "N-B")).singleElement().satisfies(result -> {
                assertThat(result.applicationId()).isEqualTo(10);
                assertThat(result.sourceVersionId()).isEqualTo("NV-N-A");
                assertThat(result.restrictionId()).isEqualTo("DR-N-A");
                assertThat(result.guidance().futureReserveImpact()).isNotNull();
                assertThat(result.guidance().futureReserveImpact().affectedNoticeId()).isEqualTo("N-B");
                assertThat(result.guidance().futureReserveImpact().affectedNoticeName()).isEqualTo("공고 N-B");
            });
    }

    @Test
    @DisplayName("공고 상세는 기록 공고에만 조항이 있어도 기록 공고를 근거로 안내한다")
    void noticeReviewUsesRecordEvidenceWhenTargetHasNoClause() {
        var query = mock(RestrictionMatchQueryRepository.class);
        var record = reserveContext(10, "N-A", LocalDate.of(2026, 4, 1), true);
        var target = reserveContext(0, "N-B", LocalDate.of(2026, 5, 1), false);
        when(query.findRecords(7, Set.of(10L))).thenReturn(List.of(record));
        when(query.findNotice("N-B")).thenReturn(Optional.of(target));
        when(query.findReserveRecordsForNotice(7, Set.of(10L))).thenReturn(List.of(record));
        when(query.findReserveNotice("N-B")).thenReturn(Optional.of(target));

        assertThat(new RestrictionMatchService(query, TestClocks.DEFAULT)
            .findForNotice(7, Set.of(10L), "N-B")).singleElement().satisfies(result -> {
                assertThat(result.applicationId()).isEqualTo(10);
                assertThat(result.restrictionId()).isEqualTo("DR-N-A");
                assertThat(result.guidance().sourceNoticeId()).isEqualTo("N-A");
                assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-B");
                assertThat(result.guidance().label()).isEqualTo(MultipleApplicationRule.Label.FUTURE_IMPACT);
            });
    }

    @Test
    @DisplayName("공고 상세 예비 대조는 법정 유형이 다르거나 기록 상태가 예비가 아니면 생략한다")
    void noticeReviewExcludesDifferentTypeAndNonReserveRecord() {
        var query = mock(RestrictionMatchQueryRepository.class);
        var differentType = reserveContext(10, "N-A", LocalDate.of(2026, 4, 1), true);
        var target = reserveContext(0, "N-B", LocalDate.of(2026, 5, 1), true);
        var nonReserve = new RestrictionMatchQueryRepository.MatchRecord(11, "NV-N-C", 0,
            new MultipleApplicationRule.Record("N-C", "공고 N-C", "LH:HAPPY", ApplicationStatus.SELECTED, false,
                null, false), Procedure.UNKNOWN, differentType.restrictions(),
            new ReserveReplacementRule.Facts("HAPPY", LocalDate.of(2026, 4, 1), true, null, null));
        when(query.findRecords(7, Set.of(10L, 11L))).thenReturn(List.of(differentType, nonReserve));
        when(query.findNotice("N-B")).thenReturn(Optional.of(target));
        when(query.findReserveRecordsForNotice(7, Set.of(10L, 11L))).thenReturn(List.of(differentType, nonReserve));
        when(query.findReserveNotice("N-B")).thenReturn(Optional.of(target));

        assertThat(new RestrictionMatchService(query, TestClocks.DEFAULT)
            .findForNotice(7, Set.of(10L, 11L), "N-B")).singleElement()
            .satisfies(result -> assertThat(result.applicationId()).isEqualTo(10));
    }

    @Test
    @DisplayName("카드 조회는 당첨·계약 완료 기록을 신호로 읽어 입주 명부 제외 안내를 합치고 공고 상세 조회는 합치지 않는다")
    void cardReviewAddsMoveInClearButNoticeReviewDoesNot() {
        var query = mock(RestrictionMatchQueryRepository.class);
        var card = moveInContext(10, "N-A", ApplicationStatus.RESERVE, "MOVE_IN_CLEAR", true);
        var signal = moveInContext(20, "N-B", ApplicationStatus.CONTRACTED, null, true);
        when(query.findRecords(7, Set.of(10L))).thenReturn(List.of(card));
        when(query.findMoveInSignals(7)).thenReturn(List.of(signal));
        when(query.findProductKey("N-C")).thenReturn(Optional.of("LH:NATIONAL"));
        var service = new RestrictionMatchService(query, TestClocks.DEFAULT);

        assertThat(service.findForRecords(7, Set.of(10L))).singleElement().satisfies(result -> {
            assertThat(result.applicationId()).isEqualTo(10);
            assertThat(result.restrictionId()).isEqualTo("DR-N-A");
            assertThat(result.sourceVersionId()).isEqualTo("NV-N-A");
            assertThat(result.guidance().restrictionCode()).isEqualTo("MOVE_IN_CLEAR");
            assertThat(result.guidance().wording()).isEqualTo(Wording.MOVE_IN_MAY_CLEAR);
            assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-B");
            assertThat(result.guidance().counterpartStatus()).isEqualTo(ApplicationStatus.CONTRACTED);
        });
        assertThat(service.findForNotice(7, Set.of(10L), "N-C")).isEmpty();
    }

    @Test
    @DisplayName("요청한 기록에 신호 기록이 없어도 본인의 신호 기록으로 안내하고 조항이 없으면 안내하지 않는다")
    void signalIsReadByMemberAndNeedsClauseOnEitherSide() {
        var query = mock(RestrictionMatchQueryRepository.class);
        var cardWithoutClause = moveInContext(10, "N-A", ApplicationStatus.RESERVE, null, false);
        var signalWithClause = moveInContext(20, "N-B", ApplicationStatus.SELECTED, "MOVE_IN_CLEAR", false);
        when(query.findRecords(7, Set.of(10L))).thenReturn(List.of(cardWithoutClause));
        when(query.findMoveInSignals(7)).thenReturn(List.of(signalWithClause));
        var service = new RestrictionMatchService(query, TestClocks.DEFAULT);

        assertThat(service.findForRecords(7, Set.of(10L))).singleElement().satisfies(result -> {
            assertThat(result.applicationId()).isEqualTo(10);
            assertThat(result.restrictionId()).isEqualTo("DR-N-B");
            assertThat(result.sourceVersionId()).isEqualTo("NV-N-B");
        });

        when(query.findMoveInSignals(7)).thenReturn(
            List.of(moveInContext(20, "N-B", ApplicationStatus.SELECTED, null, false)));
        assertThat(service.findForRecords(7, Set.of(10L))).isEmpty();
    }

    private static RestrictionMatchQueryRepository.MatchRecord moveInContext(long id, String noticeId,
        ApplicationStatus status, @Nullable String code, boolean conflict) {
        var record = new MultipleApplicationRule.Record(noticeId, "공고 " + noticeId, "LH:NATIONAL", status, false,
            null, false);
        var restrictions = code == null
            ? List.<RestrictionMatchQueryRepository.SourceRestriction>of()
            : List.of(new RestrictionMatchQueryRepository.SourceRestriction("DR-" + noticeId,
                new MultipleApplicationRule.Restriction(Set.of(code), List.of(), true, conflict, null, null,
                    List.of("clause-" + noticeId))));
        var facts = new ReserveReplacementRule.Facts("NATIONAL", null, false, null, null);
        return new RestrictionMatchQueryRepository.MatchRecord(id, "NV-" + noticeId, 0, record,
            Procedure.UNKNOWN, restrictions, facts);
    }

    private static RestrictionMatchQueryRepository.MatchRecord reserveContext(long id, String noticeId,
        LocalDate noticeDate, boolean withReplacedClause) {
        var record = new MultipleApplicationRule.Record(noticeId, "공고 " + noticeId, "LH:NATIONAL",
            ApplicationStatus.RESERVE, false, null, false);
        var restrictions = withReplacedClause
            ? List.of(new RestrictionMatchQueryRepository.SourceRestriction("DR-" + noticeId,
                new MultipleApplicationRule.Restriction(Set.of("RESERVE_REPLACED"), List.of(), true, false, null,
                    null, List.of("clause-" + noticeId))))
            : List.<RestrictionMatchQueryRepository.SourceRestriction>of();
        var facts = new ReserveReplacementRule.Facts("NATIONAL", noticeDate, true, null, null);
        return new RestrictionMatchQueryRepository.MatchRecord(id, "NV-" + noticeId, 0, record,
            Procedure.UNKNOWN, restrictions, facts);
    }

    @Test
    @DisplayName("같은 공고를 타 공고로 오인하여 중복신청 제한을 안내하지 않는다")
    void sameNoticeIsNotTreatedAsAnotherApplicationNotice() {
        var query = mock(RestrictionMatchQueryRepository.class);
        var record = new MultipleApplicationRule.Record("jeju", "제주 청년매입", "youth",
            ApplicationStatus.DOCUMENT_TARGET, false, null, true);
        var restriction = new MultipleApplicationRule.Restriction(Set.of("DOC_SUBMITTED"), List.of(),
            true, false, null, null, List.of("clause"));
        when(query.findRecords(7, Set.of(10L))).thenReturn(List.of(
            new RestrictionMatchQueryRepository.MatchRecord(10, "NV-1", 0, record, Procedure.DOCS_FIRST,
                List.of(new RestrictionMatchQueryRepository.SourceRestriction("DR-1", restriction)))));
        when(query.findProductKey("jeju")).thenReturn(Optional.of("youth"));
        var service = new RestrictionMatchService(query, TestClocks.DEFAULT);
        assertThat(service.findForNotice(7, Set.of(10L), "jeju")).isEmpty();
    }
}
