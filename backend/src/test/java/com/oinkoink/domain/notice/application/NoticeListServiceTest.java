package com.oinkoink.domain.notice.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.application.NoticeJudgmentService;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentFailureReason;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentSummary;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeResult;
import com.oinkoink.domain.judgment.infrastructure.client.dto.TrackSummary;
import com.oinkoink.domain.notice.application.NoticeListResponse.Amounts;
import com.oinkoink.domain.notice.application.NoticeListResponse.Region;
import com.oinkoink.domain.notice.domain.ReceiptPeriod;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.Analysis;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.Publication;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.Recruitment;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.RegionCoverage;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.SupplyClassification;
import com.oinkoink.domain.notice.infrastructure.NoticeListReader;

class NoticeListServiceTest {

    private final NoticeListReader reader = mock(NoticeListReader.class);
    private final NoticeJudgmentService judgments = mock(NoticeJudgmentService.class);
    private final NoticeListService service = new NoticeListService(reader, judgments,
        Clock.fixed(Instant.parse("2026-11-02T03:00:00Z"), ZoneId.of("Asia/Seoul")));

    @Test
    void pagesTwentyAndFetchesOnlyOneBatchForVisibleCards() {
        List<NoticeCandidate> notices = IntStream.range(0, 45).mapToObj(i -> notice("N" + i, "2026-11-10T18:00"))
            .toList();
        when(reader.findNotices(any())).thenReturn(notices);
        when(judgments.findNoticeJudgmentSummaries(eq("minsu"), anyList())).thenReturn(List.of());
        NoticeListResponse response = service.findNotices(NoticeSearchQuery.empty(), "minsu");
        assertThat(response.items()).hasSize(20);
        assertThat(response.totalElements()).isEqualTo(45);
        assertThat(response.hasNext()).isTrue();
        verify(reader).findNotices(NoticeSearchQuery.empty());
        verify(judgments).findNoticeJudgmentSummaries("minsu",
            response.items().stream().map(NoticeListResponse.Card::noticeVersionId).toList());
    }

    @Test
    void resultFilterRunsBeforePagingAndUsesRepresentativeResult() {
        List<NoticeCandidate> notices = IntStream.range(0, 25).mapToObj(i -> notice("N" + i, "2026-11-10T18:00"))
            .toList();
        when(reader.findNotices(any())).thenReturn(notices);
        when(judgments.findNoticeJudgmentSummaries(eq("minsu"), anyList())).thenReturn(
            IntStream.range(0, 25).mapToObj(i -> NoticeJudgmentSummary.judged("VN" + i,
                new NoticeResult(i == 24 ? "ELIGIBLE" : "INELIGIBLE", i == 24 ? 1 : 0, 2, "track"), List.of()))
                .toList());
        NoticeListResponse response = service.findNotices(query(List.of("ELIGIBLE"), false), "minsu");
        assertThat(response.totalElements()).isEqualTo(1);
        assertThat(response.items()).singleElement().satisfies(card -> {
            assertThat(card.noticeId()).isEqualTo("N24");
            assertThat(card.judgment()).isNotNull()
                .extracting(NoticeJudgmentSummary::unitCountLabel).isEqualTo("지원 가능 1 / 전체 2");
        });
    }

    @Test
    void requestFailureKeepsWholeListAndDisablesResultFilter() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00"),
            notice("B", "2026-11-10T18:00")));
        when(judgments.findNoticeJudgmentSummaries(eq("minsu"), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.judged("VA", new NoticeResult("ELIGIBLE", 1, 1, "track"), List.of()),
            NoticeJudgmentSummary.failed("VB", JudgmentFailureReason.TIMEOUT)));
        NoticeListResponse response = service.findNotices(query(List.of("ELIGIBLE"), false), "minsu");
        assertThat(response.items()).hasSize(2);
        assertThat(response.judgmentAvailability()).isEqualTo("PARTIAL");
        assertThat(response.resultFilterEnabled()).isFalse();
        assertThat(response.judgmentMessage()).contains("다시 시도");
        assertThat(response.items().get(1).judgment()).isNull();
        assertThat(response.items().getFirst().judgment()).isNotNull();
    }

    @Test
    void notReadyAppearsInNoJudgmentFilterWithAnalyzingBadge() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00")));
        when(judgments.findNoticeJudgmentSummaries(eq("minsu"), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.withoutResult("VA", JudgmentStatus.UPDATING)));
        NoticeListResponse response = service.findNotices(query(List.of("NONE"), false), "minsu");
        assertThat(response.items()).singleElement().satisfies(card -> assertThat(card.badges()).contains("ANALYZING"));
    }

    @Test
    void noProfileDisablesResultFilterWithoutDroppingCards() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00")));
        when(judgments.findNoticeJudgmentSummaries(eq("minsu"), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.withoutResult("VA", JudgmentStatus.NOT_EVALUATED)));
        NoticeListResponse response = service.findNotices(query(List.of("ELIGIBLE"), false), "minsu");
        assertThat(response.items()).hasSize(1);
        assertThat(response.resultFilterEnabled()).isFalse();
        assertThat(response.judgmentAvailability()).isEqualTo("NOT_EVALUATED");
    }

    @Test
    void unsupportedNoticeDoesNotMakeCompleteRequestFailurePartial() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00"),
            notice("B", "2026-11-10T18:00")));
        when(judgments.findNoticeJudgmentSummaries(eq("minsu"), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.failed("VA", JudgmentFailureReason.CONNECTION),
            NoticeJudgmentSummary.withoutResult("VB", JudgmentStatus.NOT_SUPPORTED)));
        assertThat(service.findNotices(NoticeSearchQuery.empty(), "minsu").judgmentAvailability()).isEqualTo("FAILED");
    }

    @Test
    void closedWindowUsesKstCalendarDaysAndDefaultHidesClosed() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("border", "2026-10-03T09:00"),
            notice("old", "2026-10-02T23:59"), notice("open", "2026-11-10T18:00")));
        assertThat(service.findNotices(NoticeSearchQuery.empty(), null).items())
            .extracting(NoticeListResponse.Card::noticeId).containsExactly("open");
        assertThat(service.findNotices(query(List.of(), true), null).items())
            .extracting(NoticeListResponse.Card::noticeId).containsExactly("open", "border");
        verifyNoInteractions(judgments);
    }

    @Test
    void userTypeHighlightIsIndependentOfEligibilityAndDeduplicatedByType() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00", List.of(
            new NoticeCandidate.Applicant("young-1", "YOUTH", "청년 일반"),
            new NoticeCandidate.Applicant("young-2", "YOUTH", "청년 우선"),
            new NoticeCandidate.Applicant("couple", "NEWLYWED", "신혼부부")))));
        when(judgments.findNoticeJudgmentSummaries(eq("minsu"), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.judged("VA", new NoticeResult("INELIGIBLE", 0, 1, "young-1"), List.of(
                new TrackSummary("young-1", "INELIGIBLE", null, "MATCH"),
                new TrackSummary("young-2", "INELIGIBLE", null, "NO_MATCH"),
                new TrackSummary("couple", "ELIGIBLE", null, "NO_MATCH")))));
        List<NoticeListResponse.ApplicantChip> chips = service.findNotices(NoticeSearchQuery.empty(), "minsu")
            .items().getFirst().applicantTypes();
        assertThat(chips).hasSize(2);
        assertThat(chips.stream().filter(chip -> chip.code().equals("YOUTH")).findFirst().orElseThrow().matchesUser())
            .isTrue();
        assertThat(chips.stream().filter(chip -> chip.code().equals("NEWLYWED")).findFirst().orElseThrow()
            .matchesUser())
            .isFalse();
        assertThat(chips).allMatch(chip -> !chip.selected());
    }

    private static NoticeSearchQuery query(List<String> results, boolean includeClosed) {
        return new NoticeSearchQuery("", List.of(), List.of(), List.of(), List.of(), List.of(), List.of(),
            results, includeClosed, 0);
    }

    private static NoticeCandidate notice(String id, String end) {
        return notice(id, end, List.of());
    }

    private static NoticeCandidate notice(String id, String end, List<NoticeCandidate.Applicant> applicants) {
        SupplyClassification supply = new SupplyClassification(
            "PURCHASE",
            "LH|PURCHASE|청년매입임대",
            "청년매입임대",
            "UNIT");
        Publication publication = new Publication(
            LocalDate.parse("2026-09-01"),
            LocalDate.parse("2026-10-01"),
            false,
            false);
        RegionCoverage regionCoverage = new RegionCoverage(
            List.of(new Region("11680", "서울", "강남구")),
            false,
            false);
        Recruitment recruitment = new Recruitment(
            false,
            List.of(new ReceiptPeriod(LocalDateTime.parse("2026-09-01T09:00"), LocalDateTime.parse(end), "", false)),
            applicants,
            List.of(),
            new Amounts(1000000L, 2000000L, null, null));
        Analysis analysis = new Analysis(true, "COMPLETE");

        return new NoticeCandidate(
            id,
            "V" + id,
            "공고 " + id,
            "LH",
            supply,
            publication,
            regionCoverage,
            recruitment,
            analysis);
    }
}
