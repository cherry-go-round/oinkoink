package com.oinkoink.domain.notice.detail.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RankRule;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.SelectionMethod;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.WaitlistValidity;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.NoticeTrack;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse.Track;

/**
 * 샘플에 없는 A5 규칙(-357): 목록 밖 단계 → OTHER, 예비입주자 기간, 전환 대상이 같은 버전에 있을 때만 내림.
 */
class NoticeSelectionRulesTest {

    private static final long VERSION_ID = 10L;

    private final NoticeQueryRepository noticeQuery = mock(NoticeQueryRepository.class);
    private final NoticeTrackQueryRepository trackQuery = mock(NoticeTrackQueryRepository.class);
    private final NoticeSelectionService service = new NoticeSelectionService(noticeQuery, trackQuery);

    @Test
    void unknownStepBecomesOtherAndTransferMustBeInTheSameVersion() {
        when(noticeQuery.findCurrentVersion("N-1")).thenReturn(Optional.of(new NoticeVersion(1L, "N-1",
            "https://example.test", VERSION_ID, "NV-1", 1, null, 0, "COMPLETE", "ACTIVE", "COMPLETE", "COMPLEX")));
        when(trackQuery.findTracks(VERSION_ID, 0)).thenReturn(List.of(
            new NoticeTrack("AT-priority", "YOUTH", "PRIORITY", "HOUSE", null),
            new NoticeTrack("AT-general", "YOUTH", "GENERAL", "HOUSE", null)));
        when(noticeQuery.findSelectionMethods(VERSION_ID, 0)).thenReturn(List.of(
            new SelectionMethod("AT-priority", List.of("PRIORITY", "INTERVIEW", "LOTTERY"), null, 30.0,
                "AT-general", new WaitlistValidity(6, "MONTHS", "WINNER_ANNOUNCE", false), List.of("C-1", "C-2")),
            new SelectionMethod("AT-general", List.of("LOTTERY"), null, null, "AT-other-version", null,
                List.of("C-3"))));
        when(noticeQuery.findRankRules(VERSION_ID, 0)).thenReturn(List.of(
            new RankRule("AT-priority", 2, "R-2", "INCOME", "2순위 원문", null, List.of(), false),
            new RankRule("AT-priority", 1, "R-1", "WELFARE_BASIC", "1순위 원문", null, List.of(), false),
            new RankRule(null, 1, "R-3", "RESIDENCE", "공고 공통 규칙", null, List.of(), false)));

        SelectionMethodsResponse response = service.getSelectionMethods("N-1");
        Track priority = response.tracks().getFirst();
        Track general = response.tracks().getLast();

        assertThat(response.noticeDate()).isNull();
        assertThat(priority.stepCodes()).containsExactly("PRIORITY", "OTHER", "LOTTERY");
        assertThat(priority.rankLevels()).containsExactly(
            new SelectionMethodsResponse.RankLevel(1, List.of("1순위 원문")),
            new SelectionMethodsResponse.RankLevel(2, List.of("2순위 원문")));
        assertThat(priority.priorityRatio()).isEqualTo(30.0);
        assertThat(priority.shortfallTransferTrackId()).isEqualTo("AT-general");
        assertThat(priority.waitlistValidity())
            .isEqualTo(new SelectionMethodsResponse.WaitlistValidity(6, "MONTHS", "WINNER_ANNOUNCE", false));
        // 같은 공고 버전의 신청 구분이 아니면 잇지 않는다
        assertThat(general.shortfallTransferTrackId()).isNull();
        assertThat(general.rankLevels()).isEmpty();
    }

    @Test
    void waitlistWithoutPeriodKeepsNoLimit() {
        when(noticeQuery.findCurrentVersion("N-3")).thenReturn(Optional.of(new NoticeVersion(3L, "N-3",
            "https://example.test", 30L, "NV-3", 1, null, 0, "COMPLETE", "ACTIVE", "COMPLETE", "COMPLEX")));
        when(trackQuery.findTracks(30L, 0)).thenReturn(List.of(
            new NoticeTrack("AT-youth", "YOUTH", "GENERAL", "COMPLEX", null)));
        when(noticeQuery.findSelectionMethods(30L, 0)).thenReturn(List.of(
            new SelectionMethod("AT-youth", List.of("RANK"), null, null, null,
                new WaitlistValidity(null, null, null, true), List.of("C-1"))));
        when(noticeQuery.findRankRules(30L, 0)).thenReturn(List.of());

        assertThat(service.getSelectionMethods("N-3").tracks().getFirst().waitlistValidity())
            .isEqualTo(new SelectionMethodsResponse.WaitlistValidity(null, null, null, true));
    }

    @Test
    void noPublishedRevisionMeansNoTracks() {
        when(noticeQuery.findCurrentVersion("N-2")).thenReturn(Optional.of(new NoticeVersion(2L, "N-2",
            "https://example.test", 20L, "NV-2", 1, LocalDate.of(2026, 11, 1), null, "COMPLETE", "ACTIVE", null,
            null)));

        assertThat(service.getSelectionMethods("N-2").tracks()).isEmpty();
    }
}
