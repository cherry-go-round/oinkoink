package com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchService.RestrictionMatch;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Guidance;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;

class MultipleApplicationGuidanceServiceTest {
    private static final long MEMBER_ID = 7;

    private final ApplicationRecordQueryRepository cards = mock(ApplicationRecordQueryRepository.class);
    private final RestrictionMatchService reviews = mock(RestrictionMatchService.class);
    private final MultipleApplicationGuidanceService service = new MultipleApplicationGuidanceService(cards, reviews);

    @Test
    @DisplayName("회원의 진행 중 기록 전체를 대조해 지금 신청 불가 먼저 전체 안내를 반환한다")
    void findsAllNoticesOfActiveRecordsInDisplayOrder() {
        activeRecords(1, 2);
        when(reviews.findForRecords(MEMBER_ID, Set.of(1L, 2L))).thenReturn(List.of(
            review(2, "dup-c", Label.FUTURE_IMPACT, List.of("LH:YOUTH")),
            review(1, "dup-a", Label.CURRENT_RESTRICTION, List.of("LH:YOUTH")),
            review(2, "dup-b", Label.CURRENT_RESTRICTION, List.of("LH:YOUTH"))));
        when(reviews.findProductNames(anyList())).thenReturn(Map.of("LH:YOUTH", "청년매입임대"));

        var response = service.findActiveNotices(MEMBER_ID);

        assertThat(response.totalCount()).isEqualTo(3);
        assertThat(response.items()).extracting(Item::restrictionId).containsExactly("dup-b", "dup-a", "dup-c");
    }

    @Test
    @DisplayName("진행 중 기록이 없으면 대조하지 않고 빈 목록이다")
    void noActiveRecordsSkipsReview() {
        when(cards.findActiveSummaries(MEMBER_ID)).thenReturn(List.of());

        var response = service.findActiveNotices(MEMBER_ID);

        assertThat(response.totalCount()).isZero();
        assertThat(response.items()).isEmpty();
        verifyNoInteractions(reviews);
    }

    @Test
    @DisplayName("대조 오류는 빈 목록으로 바꾸지 않고 그대로 전달한다")
    void reviewFailureIsNotSwallowed() {
        activeRecords(1);
        when(reviews.findForRecords(MEMBER_ID, Set.of(1L))).thenThrow(new IllegalStateException("대조 실패"));

        assertThatThrownBy(() -> service.findActiveNotices(MEMBER_ID)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("카드에는 기록별로 표시 순서가 가장 앞선 안내 하나만 준다")
    void cardKeepsFirstNoticePerRecord() {
        when(reviews.findForRecords(MEMBER_ID, Set.of(1L, 2L))).thenReturn(List.of(
            review(1, "dup-future", Label.FUTURE_IMPACT, List.of()),
            review(1, "dup-current", Label.CURRENT_RESTRICTION, List.of()),
            review(2, "dup-check", Label.STATUS_CHECK, List.of())));

        var notices = service.findNotices(MEMBER_ID, Set.of(1L, 2L));

        assertThat(notices).containsOnlyKeys(1L, 2L);
        assertThat(notices.get(1L).restrictionId()).isEqualTo("dup-current");
        assertThat(notices.get(2L).restrictionId()).isEqualTo("dup-check");
    }

    @Test
    @DisplayName("비교 범위는 원문 순서의 표시명으로 내리고 하나라도 없으면 줄여 보이지 않게 비운다")
    void sameTypeNamesKeepOrderAndAreEmptyWhenAnyNameIsMissing() {
        when(reviews.findForRecords(MEMBER_ID, Set.of(1L, 2L))).thenReturn(List.of(
            review(1, "dup-a", Label.CURRENT_RESTRICTION, List.of("LH:YOUTH", "LH:NEWLYWED")),
            review(2, "dup-b", Label.CURRENT_RESTRICTION, List.of("LH:YOUTH", "LH:UNMAPPED"))));
        when(reviews.findProductNames(anyList())).thenReturn(Map.of(
            "LH:YOUTH", "청년", "LH:NEWLYWED", "신혼"));

        var notices = service.findNotices(MEMBER_ID, Set.of(1L, 2L));

        assertThat(notices.get(1L).sameTypeNames()).containsExactly("청년", "신혼");
        assertThat(notices.get(2L).sameTypeNames()).isEmpty();
    }

    private void activeRecords(long... ids) {
        var records = Arrays.stream(ids)
            .mapToObj(id -> new RecordSummary(id, "N-OLD", "LH", "기존 공고", "DOCUMENT_TARGET", null, null, null))
            .toList();
        when(cards.findActiveSummaries(MEMBER_ID)).thenReturn(records);
    }

    private static RestrictionMatch review(long applicationId, String restrictionId, Label label,
        List<String> products) {
        return new RestrictionMatch(applicationId, "NV-OLD", 1, restrictionId, products,
            new Guidance("DOC_SUBMITTED", label, Wording.RESTRICTED, ReleaseEvent.ANNOUNCEMENT,
                LocalDate.of(2026, 12, 14), false, "N-OLD", "제주 청년매입", List.of("C-1")));
    }
}
