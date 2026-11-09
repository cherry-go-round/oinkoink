package com.oinkoink.domain.housingapplication.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.application.MultipleApplicationReviewService.Review;
import com.oinkoink.domain.housingapplication.application.dto.response.MultipleApplicationNoticeResponse;
import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule.Guidance;
import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule.Wording;
import com.oinkoink.domain.notice.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.application.exception.NoticeDetailNotFoundException;

class NoticeMultipleApplicationServiceTest {
    private static final long MEMBER_ID = 7;
    private static final String NOTICE_ID = "N-NEW";

    private final ApplicationRecordQueryRepository cards = mock(ApplicationRecordQueryRepository.class);
    private final NoticeQueryRepository notices = mock(NoticeQueryRepository.class);
    private final MultipleApplicationReviewService reviews = mock(MultipleApplicationReviewService.class);
    private final MultipleApplicationReviewQueryRepository query = mock(MultipleApplicationReviewQueryRepository.class);
    private final NoticeMultipleApplicationService service =
        new NoticeMultipleApplicationService(notices, cards, reviews, new MultipleApplicationNoticeAssembler(query));

    @BeforeEach
    void currentNotice() {
        when(notices.findCurrentVersion(NOTICE_ID)).thenReturn(Optional.of(mock(NoticeVersion.class)));
    }

    @Test
    @DisplayName("지금 신청 불가를 먼저 두고 같은 라벨은 최근 기록·조항 ID 순으로 전체를 반환한다")
    void ordersByLabelThenRecentRecordAndKeepsAll() {
        activeRecords(1, 2, 3);
        when(reviews.findForNotice(MEMBER_ID, Set.of(1L, 2L, 3L), NOTICE_ID)).thenReturn(List.of(
            review(3, "dup-c", Label.STATUS_CHECK),
            review(1, "dup-a", Label.FUTURE_IMPACT),
            review(1, "dup-b", Label.CURRENT_RESTRICTION),
            review(2, "dup-z", Label.CURRENT_RESTRICTION),
            review(2, "dup-y", Label.CURRENT_RESTRICTION)));

        var response = service.findNotices(MEMBER_ID, NOTICE_ID);

        assertThat(response.totalCount()).isEqualTo(5);
        assertThat(response.items()).extracting(MultipleApplicationNoticeResponse.Item::restrictionId)
            .containsExactly("dup-y", "dup-z", "dup-b", "dup-a", "dup-c");
    }

    @Test
    @DisplayName("안내 항목은 기록 ID 문자열·라벨·문형·값·기존 공고를 그대로 전달한다")
    void mapsReviewToResponseItem() {
        activeRecords(1024);
        when(reviews.findForNotice(MEMBER_ID, Set.of(1024L), NOTICE_ID)).thenReturn(List.of(
            review(1024, "dup-a", Label.FUTURE_IMPACT)));
        when(query.findProductNames(Set.of("LH:YOUTH"))).thenReturn(Map.of("LH:YOUTH", "청년매입임대"));

        var item = service.findNotices(MEMBER_ID, NOTICE_ID).items().getFirst();

        assertThat(item).isEqualTo(new MultipleApplicationNoticeResponse.Item(
            "1024",
            "dup-a",
            "DOC_SUBMITTED",
            Label.FUTURE_IMPACT,
            Wording.WILL_RESTRICT,
            "N-OLD",
            "제주 청년매입",
            ReleaseEvent.ANNOUNCEMENT,
            LocalDate.of(2026, 12, 14),
            false,
            List.of("청년매입임대")));
    }

    @Test
    @DisplayName("진행 중 기록이 없으면 대조를 호출하지 않고 빈 목록이다")
    void noRecordsSkipsReview() {
        when(cards.findActiveSummaries(MEMBER_ID)).thenReturn(List.of());

        var response = service.findNotices(MEMBER_ID, NOTICE_ID);

        assertThat(response.totalCount()).isZero();
        assertThat(response.items()).isEmpty();
        verifyNoInteractions(reviews);
    }

    @Test
    @DisplayName("없는 공고는 기록을 조회하지 않고 공고 없음 예외다")
    void unknownNoticeIsNotFound() {
        when(notices.findCurrentVersion("N-NONE")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.findNotices(MEMBER_ID, "N-NONE"))
            .isInstanceOf(NoticeDetailNotFoundException.class);
        verifyNoInteractions(cards, reviews);
    }

    @Test
    @DisplayName("대조 오류는 빈 목록으로 바꾸지 않고 그대로 전달한다")
    void reviewFailureIsNotSwallowed() {
        activeRecords(1);
        when(reviews.findForNotice(MEMBER_ID, Set.of(1L), NOTICE_ID)).thenThrow(new IllegalStateException("대조 실패"));

        assertThatThrownBy(() -> service.findNotices(MEMBER_ID, NOTICE_ID))
            .isInstanceOf(IllegalStateException.class);
    }

    private void activeRecords(long... ids) {
        var records = Arrays.stream(ids)
            .mapToObj(id -> new RecordSummary(id, "N-OLD", "LH", "기존 공고", "DOCUMENT_TARGET", null, null, null))
            .toList();
        when(cards.findActiveSummaries(MEMBER_ID)).thenReturn(records);
    }

    private static Review review(long applicationId, String restrictionId, Label label) {
        return new Review(applicationId, "NV-OLD", 1, restrictionId, List.of("LH:YOUTH"),
            new Guidance("DOC_SUBMITTED", label, Wording.WILL_RESTRICT, ReleaseEvent.ANNOUNCEMENT,
                LocalDate.of(2026, 12, 14), false, "N-OLD", "제주 청년매입", List.of("C-1")));
    }
}
