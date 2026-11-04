package com.oinkoink.domain.notice.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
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
import com.oinkoink.domain.notice.presentation.NoticeSearchRequest;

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
        when(judgments.findNoticeJudgmentSummaries(eq(1L), anyList())).thenReturn(List.of());
        NoticeListResponse response = service.findNotices(NoticeSearchQuery.empty(), 1L);
        assertThat(response.items()).hasSize(20);
        assertThat(response.totalElements()).isEqualTo(45);
        assertThat(response.hasNext()).isTrue();
        verify(reader).findNotices(NoticeSearchQuery.empty());
        verify(judgments).findNoticeJudgmentSummaries(1L,
            response.items().stream().map(NoticeListResponse.Card::noticeVersionId).toList());
    }

    @Test
    void resultFilterRunsBeforePagingAndUsesRepresentativeResult() {
        List<NoticeCandidate> notices = IntStream.range(0, 25).mapToObj(i -> notice("N" + i, "2026-11-10T18:00"))
            .toList();
        when(reader.findNotices(any())).thenReturn(notices);
        when(judgments.findNoticeJudgmentSummaries(eq(1L), anyList())).thenReturn(
            IntStream.range(0, 25).mapToObj(i -> NoticeJudgmentSummary.judged("VN" + i,
                new NoticeResult(i == 24 ? "ELIGIBLE" : "INELIGIBLE", i == 24 ? 1 : 0, 2, "track"), List.of()))
                .toList());
        NoticeListResponse response = service.findNotices(query(List.of("ELIGIBLE"), false), 1L);
        assertThat(response.totalElements()).isEqualTo(1);
        assertThat(response.items()).singleElement().satisfies(card -> {
            assertThat(card.noticeId()).isEqualTo("N24");
            assertThat(card.judgment()).isNotNull()
                .extracting(NoticeJudgmentSummary::unitCountLabel).isEqualTo("지원 가능 1 / 전체 2");
        });
    }

    @Test
    void partialRequestFailureKeepsSuccessfulResultsAndNoResultFilter() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00"),
            notice("B", "2026-11-10T18:00")));
        when(judgments.findNoticeJudgmentSummaries(eq(1L), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.judged("VA", new NoticeResult("ELIGIBLE", 1, 1, "track"), List.of()),
            NoticeJudgmentSummary.failed("VB", JudgmentFailureReason.TIMEOUT)));
        NoticeListResponse response = service.findNotices(query(List.of("ELIGIBLE", "NO_RESULT"), false), 1L);
        assertThat(response.items()).hasSize(2);
        assertThat(response.judgmentAvailability()).isEqualTo("PARTIAL");
        assertThat(response.resultFilterEnabled()).isTrue();
        assertThat(response.judgmentMessage()).isNull();
        assertThat(response.items().get(1).judgment()).isNull();
        assertThat(response.items().getFirst().judgment()).isNotNull();
    }

    @Test
    void notReadyAppearsInNoJudgmentFilterWithAnalyzingBadge() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00")));
        when(judgments.findNoticeJudgmentSummaries(eq(1L), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.withoutResult("VA", JudgmentStatus.UPDATING)));
        NoticeListResponse response = service.findNotices(query(List.of("NO_RESULT"), false), 1L);
        assertThat(response.items()).singleElement().satisfies(card -> assertThat(card.badges()).contains("ANALYZING"));
    }

    @Test
    void noProfileDisablesResultFilterWithoutDroppingCards() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00")));
        when(judgments.findNoticeJudgmentSummaries(eq(1L), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.withoutResult("VA", JudgmentStatus.NOT_EVALUATED)));
        NoticeListResponse response = service.findNotices(query(List.of("ELIGIBLE"), false), 1L);
        assertThat(response.items()).hasSize(1);
        assertThat(response.resultFilterEnabled()).isFalse();
        assertThat(response.judgmentAvailability()).isEqualTo("NOT_EVALUATED");
    }

    @Test
    void unsupportedNoticeDoesNotMakeCompleteRequestFailurePartial() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00"),
            notice("B", "2026-11-10T18:00")));
        when(judgments.findNoticeJudgmentSummaries(eq(1L), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.failed("VA", JudgmentFailureReason.CONNECTION),
            NoticeJudgmentSummary.withoutResult("VB", JudgmentStatus.NOT_SUPPORTED)));
        assertThat(service.findNotices(NoticeSearchQuery.empty(), 1L).judgmentAvailability()).isEqualTo("FAILED");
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
        when(judgments.findNoticeJudgmentSummaries(eq(1L), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.judged("VA", new NoticeResult("INELIGIBLE", 0, 1, "young-1"), List.of(
                new TrackSummary("young-1", "INELIGIBLE", null, "MATCH"),
                new TrackSummary("young-2", "INELIGIBLE", null, "NO_MATCH"),
                new TrackSummary("couple", "ELIGIBLE", null, "NO_MATCH")))));
        List<NoticeListResponse.ApplicantChip> chips = service.findNotices(NoticeSearchQuery.empty(), 1L)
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

    @Test
    void publicPageKeepsLatestContractAndSeparateUserChips() {
        when(reader.findRegionCodes(List.of())).thenReturn(List.of());
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00", List.of(
            new NoticeCandidate.Applicant("young", "YOUTH", "청년")))));
        when(judgments.findNoticeJudgmentSummaries(eq(1L), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.judged("VA", new NoticeResult("INELIGIBLE", 0, 2, "young"), List.of(
                new TrackSummary("young", "INELIGIBLE",
                    new com.oinkoink.domain.judgment.infrastructure.client.dto.ScopeUnit("RANK", 3), "MATCH")))));
        NoticePageResponse response = service.findPage(NoticeSearchQuery.empty(), 1L);
        assertThat(response.asOf().toString()).isEqualTo("2026-11-02T12:00+09:00");
        assertThat(response.totalCount()).isEqualTo(1);
        assertThat(response.items()).singleElement().satisfies(card -> {
            assertThat(card.applicantTypes()).containsExactly("YOUTH");
            assertThat(card.applicantTypeChips()).singleElement()
                .extracting(NoticeListResponse.ApplicantChip::matchesUser).isEqualTo(true);
            assertThat(card.receipt().status()).isEqualTo("OPEN");
            assertThat(card.assessment().result()).isEqualTo("INELIGIBLE");
            assertThat(card.assessment().bestRank()).isEqualTo(3);
            assertThat(card.assessment().eligibleUnitCount()).isZero();
        });
    }

    @Test
    void countWithoutResultDoesNotCallJudgmentAndAgreesWithPage() {
        when(reader.findRegionCodes(List.of())).thenReturn(List.of());
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00")));
        assertThat(service.countNotices(NoticeSearchQuery.empty(), 1L).totalCount()).isEqualTo(1);
        verifyNoInteractions(judgments);
    }

    @Test
    void filterChoicesExcludeOldClosedNoticesAndPreserveApplicantOrder() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("old", "2026-10-01T18:00", List.of(
            new NoticeCandidate.Applicant("old", "STUDENT", "대학생"))),
            notice("current", "2026-11-10T18:00", List.of(
                new NoticeCandidate.Applicant("new", "NEWLYWED", "신혼부부"),
                new NoticeCandidate.Applicant("youth", "YOUTH", "청년")))));
        assertThat(service.findFilterChoices().applicantTypes()).containsExactly("YOUTH", "NEWLYWED");
    }

    @Test
    void publicRequestFailureHasNoResultAndDisablesFilterOnlyWhenWholeRequestFails() {
        when(reader.findRegionCodes(List.of())).thenReturn(List.of());
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00")));
        when(judgments.findNoticeJudgmentSummaries(eq(1L), anyList())).thenReturn(List.of(
            NoticeJudgmentSummary.failed("VA", JudgmentFailureReason.TIMEOUT)));
        NoticePageResponse response = service.findPage(query(List.of("ELIGIBLE"), false), 1L);
        assertThat(response.totalCount()).isEqualTo(1);
        assertThat(response.resultFilter().unavailableReason()).isEqualTo("LOAD_FAILED");
        assertThat(response.items()).singleElement().satisfies(card -> {
            assertThat(card.assessment().assessmentState()).isEqualTo("FAILED");
            assertThat(card.assessment().failureReason()).isEqualTo("REQUEST_FAILED");
            assertThat(card.assessment().result()).isNull();
        });
    }

    @Test
    void canceledNoticeIsClosedEvenBeforeItsScheduledDeadline() {
        NoticeCandidate open = notice("A", "2026-11-10T18:00");
        NoticeCandidate canceled = new NoticeCandidate(
            open.noticeId(),
            open.versionId(),
            open.title(),
            open.agency(),
            open.supply(),
            new Publication(LocalDate.parse("2026-10-01"), LocalDate.parse("2026-11-01"), false, true),
            open.regionCoverage(),
            open.recruitment(),
            open.analysis());
        when(reader.findNotices(any())).thenReturn(List.of(canceled));
        assertThat(service.findNotices(NoticeSearchQuery.empty(), null).items()).isEmpty();
        assertThat(service.findNotices(query(List.of(), true), null).items()).singleElement()
            .extracting(card -> card.receipt().status().name()).isEqualTo("CLOSED");
    }

    @Test
    void publicReceiptPreservesOriginalLabelsAndRounds() {
        NoticeCandidate base = notice("A", "2026-11-10T18:00");
        List<ReceiptPeriod> periods = List.of(
            new ReceiptPeriod(LocalDateTime.parse("2026-11-01T09:00"),
                LocalDateTime.parse("2026-11-03T17:00"), "1순위", false,
                new ReceiptPeriod.Source("track-1", "1순위 청약접수", "FIXED", true, true)),
            new ReceiptPeriod(LocalDateTime.parse("2026-11-04T09:00"),
                LocalDateTime.parse("2026-11-05T17:00"), "2순위", false,
                new ReceiptPeriod.Source("track-2", "2순위 청약접수", "FIXED", true, true)));
        NoticeCandidate notice = new NoticeCandidate(
            base.noticeId(),
            base.versionId(),
            base.title(),
            base.agency(),
            base.supply(),
            base.publication(),
            base.regionCoverage(),
            new Recruitment(false, periods, List.of(), List.of(), base.recruitment().amounts()),
            base.analysis());
        when(reader.findRegionCodes(List.of())).thenReturn(List.of());
        when(reader.findNotices(any())).thenReturn(List.of(notice));
        NoticePageResponse.Receipt receipt = service.findPage(NoticeSearchQuery.empty(), 1L)
            .items().getFirst().receipt();
        assertThat(receipt.rounds()).extracting(NoticePageResponse.Round::sourceLabel)
            .containsExactly("1순위 청약접수", "2순위 청약접수");
        assertThat(receipt.rounds()).extracting(NoticePageResponse.Round::status).containsExactly("OPEN", "UPCOMING");
        assertThat(receipt.end()).isNotNull().extracting(NoticePageResponse.DateTime::time).isEqualTo("17:00");
    }

    @Test
    void homeCountsMatchListWithoutJudgmentAtReceiptEndBoundary() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("open", "2026-11-10T18:00"),
            notice("closed", "2026-11-02T12:00")));
        HomeNoticeCountResponse counts = service.countHomeNotices(List.of());
        assertThat(counts).isEqualTo(new HomeNoticeCountResponse(0, 1, 1));
        verifyNoInteractions(judgments);
        assertThat(service.countNotices(new NoticeSearchRequest(
            List.of("OPEN"), null, null, null, null, null, null, null, null, null).toQuery(), 1L).totalCount())
            .isEqualTo(counts.openCount());
        assertThat(service.countNotices(new NoticeSearchRequest(
            List.of("CLOSED"), null, null, null, null, null, null, null, null, null).toQuery(), 1L).totalCount())
            .isEqualTo(counts.closedCount());
    }

    @Test
    void homeClosedCountKeepsThirtyDayBoundaryAndMatchesRegionalList() {
        NoticeCandidate base = notice("nationwide", "2026-10-20T18:00");
        NoticeCandidate nationwide = new NoticeCandidate(base.noticeId(), base.versionId(), base.title(),
            base.agency(), base.supply(), base.publication(), new RegionCoverage(List.of(), true, false),
            base.recruitment(), base.analysis());
        when(reader.findNotices(any())).thenReturn(List.of(
            notice("boundary", "2026-10-03T00:00"), notice("expired", "2026-10-02T23:59"),
            notice("open", "2026-11-10T18:00"), nationwide));
        when(reader.findRegions()).thenReturn(List.of(
            new NoticeRegionOption("11680", "11000", null, "서울", "강남구"),
            new NoticeRegionOption("41110", "41000", null, "경기", "수원시")));
        for (List<String> regions : List.of(List.<String>of(), List.of("11680"), List.of("41110"),
            List.of("11680", "41110", "11680"))) {
            HomeNoticeCountResponse counts = service.countHomeNotices(regions);
            NoticeSearchQuery closed = new NoticeSearchQuery("", List.of(), List.of(), List.of(), regions,
                List.of("CLOSED"), List.of(), List.of(), true, 0);
            assertThat(counts.closedCount()).isEqualTo(service.findNotices(closed, null).totalElements());
            assertThat(counts.closedCount()).isEqualTo(regions.equals(List.of("41110")) ? 1 : 2);
            assertThat(counts.openCount()).isEqualTo(regions.equals(List.of("41110")) ? 0 : 1);
            assertThat(counts.upcomingCount()).isZero();
        }
        verifyNoInteractions(judgments);
    }

    @Test
    void homeIncludesUpcomingAndUnknownLikeListAndCountsStartBoundaryAsOpen() {
        NoticeCandidate original = notice("base", "2026-11-10T18:00");
        Recruitment upcoming = new Recruitment(false,
            List.of(new ReceiptPeriod(LocalDateTime.parse("2026-11-03T09:00"),
                LocalDateTime.parse("2026-11-10T18:00"), "", false)),
            List.of(), List.of(), original.recruitment().amounts());
        Recruitment unknown = new Recruitment(false, List.of(), List.of(), List.of(),
            original.recruitment().amounts());
        Recruitment starting = new Recruitment(false,
            List.of(new ReceiptPeriod(LocalDateTime.parse("2026-11-02T12:00"),
                LocalDateTime.parse("2026-11-10T18:00"), "", false)),
            List.of(), List.of(), original.recruitment().amounts());
        when(reader.findNotices(any())).thenReturn(List.of(
            new NoticeCandidate("future", "future-v", original.title(), original.agency(), original.supply(),
                original.publication(), original.regionCoverage(), upcoming, original.analysis()),
            new NoticeCandidate("unknown", "unknown-v", original.title(), original.agency(), original.supply(),
                original.publication(), original.regionCoverage(), unknown, original.analysis()),
            new NoticeCandidate("starting", "starting-v", original.title(), original.agency(), original.supply(),
                original.publication(), original.regionCoverage(), starting, original.analysis())));
        assertThat(service.countHomeNotices(List.of())).isEqualTo(new HomeNoticeCountResponse(2, 1, 0));
        verifyNoInteractions(judgments);
    }

    @Test
    void homeReturnsZerosForEmptyAndPropagatesReadFailure() {
        when(reader.findNotices(any())).thenReturn(List.of());
        assertThat(service.countHomeNotices(List.of())).isEqualTo(new HomeNoticeCountResponse(0, 0, 0));
        when(reader.findNotices(any())).thenThrow(new IllegalStateException("database unavailable"));
        assertThatThrownBy(() -> service.countHomeNotices(List.of()))
            .isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(judgments);
    }

    @Test
    void homeRejectsNamesAndUnregisteredCodes() {
        assertThatThrownBy(() -> service.countHomeNotices(List.of("서울")))
            .isInstanceOf(InvalidNoticeFilterException.class);
        when(reader.findRegions()).thenReturn(List.of());
        assertThatThrownBy(() -> service.countHomeNotices(List.of("99999")))
            .isInstanceOf(InvalidNoticeFilterException.class);
        verifyNoInteractions(judgments);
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
