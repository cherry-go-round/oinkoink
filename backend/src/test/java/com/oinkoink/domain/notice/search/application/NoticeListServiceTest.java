package com.oinkoink.domain.notice.search.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.bookmark.application.dto.response.NoticeBookmarkPageResponse;
import com.oinkoink.domain.notice.bookmark.infrastructure.NoticeBookmarkRepository;
import com.oinkoink.domain.notice.bookmark.presentation.dto.NoticeBookmarkSearchRequest;
import com.oinkoink.domain.notice.detail.application.exception.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.schedule.domain.ReceiptPeriod;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.Analysis;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.Publication;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.Recruitment;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.RegionCoverage;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.SupplyClassification;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Judgment;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Outcome;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Status;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.TrackIdentity;
import com.oinkoink.domain.notice.search.application.NoticeListQueryRepository.NoticeCountCandidate;
import com.oinkoink.domain.notice.search.application.dto.request.NoticeSearchServiceRequest;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.Amounts;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.Region;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeStatusCountResponse;
import com.oinkoink.domain.notice.search.presentation.dto.NoticeSearchRequest;
import com.oinkoink.support.TestClocks;

class NoticeListServiceTest {

    private final NoticeListQueryRepository reader = mock(NoticeListQueryRepository.class);
    private final NoticeJudgmentPort judgments = mock(NoticeJudgmentPort.class);
    private final NoticeBookmarkRepository bookmarks = mock(NoticeBookmarkRepository.class);
    private final NoticeListService service = new NoticeListService(reader, judgments,
        TestClocks.fixedAt(Instant.parse("2026-11-02T03:00:00Z")), bookmarks);

    @Test
    void marksOnlyCurrentMembersBookmarksAndAnonymousIsFalse() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("N1", "2026-11-10T18:00")));
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of());
        when(bookmarks.findBookmarkedNoticeIds(1L, List.of("N1"))).thenReturn(java.util.Set.of("N1"));

        assertThat(service.findPage(NoticeSearchServiceRequest.empty(), 1L).items().getFirst().bookmarked()).isTrue();
        assertThat(service.findPage(NoticeSearchServiceRequest.empty(), null).items().getFirst().bookmarked())
            .isFalse();
    }

    @Test
    void pagesTwentyAndFetchesOnlyOneBatchForVisibleCards() {
        List<NoticeCandidate> notices = IntStream.range(0, 45).mapToObj(i -> notice("N" + i, "2026-11-10T18:00"))
            .toList();
        when(reader.findNotices(any())).thenReturn(notices);
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of());
        NoticeListResponse response = service.findNotices(NoticeSearchServiceRequest.empty(), 1L);
        assertThat(response.items()).hasSize(20);
        assertThat(response.totalElements()).isEqualTo(45);
        assertThat(response.hasNext()).isTrue();
        verify(reader).findNotices(NoticeSearchServiceRequest.empty());
        List<String> versionIds = new ArrayList<>();
        response.items().forEach(item -> versionIds.add(Objects.requireNonNull(item.noticeVersionId())));
        verify(judgments).findJudgments(1L, versionIds);
    }

    @Test
    void resultFilterRunsBeforePagingAndUsesRepresentativeResult() {
        List<NoticeCandidate> notices = IntStream.range(0, 25).mapToObj(i -> notice("N" + i, "2026-11-10T18:00"))
            .toList();
        when(reader.findNotices(any())).thenReturn(notices);
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(
            IntStream.range(0, 25).mapToObj(i -> judged("VN" + i,
                new Outcome(i == 24 ? "ELIGIBLE" : "INELIGIBLE", i == 24 ? 1 : 0, 2, null), List.of()))
                .toList());
        NoticeListResponse response = service.findNotices(query(List.of("ELIGIBLE"), false), 1L);
        assertThat(response.totalElements()).isEqualTo(1);
        assertThat(response.items()).singleElement().satisfies(card -> {
            assertThat(card.noticeId()).isEqualTo("N24");
            assertThat(card.judgment()).isNotNull()
                .extracting(Judgment::outcome).isEqualTo(new Outcome("ELIGIBLE", 1, 2, null));
        });
    }

    @Test
    void partialRequestFailureKeepsSuccessfulResultsAndNoResultFilter() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00"),
            notice("B", "2026-11-10T18:00")));
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of(
            judged("VA", new Outcome("ELIGIBLE", 1, 1, null), List.of()),
            Judgment.withoutResult("VB", Status.FAILED)));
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
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of(
            Judgment.withoutResult("VA", Status.UPDATING)));
        NoticeListResponse response = service.findNotices(query(List.of("NO_RESULT"), false), 1L);
        assertThat(response.items()).singleElement().satisfies(card -> assertThat(card.badges()).contains("ANALYZING"));
    }

    @Test
    void noProfileDisablesResultFilterWithoutDroppingCards() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00")));
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of(
            Judgment.withoutResult("VA", Status.NOT_EVALUATED)));
        NoticeListResponse response = service.findNotices(query(List.of("ELIGIBLE"), false), 1L);
        assertThat(response.items()).hasSize(1);
        assertThat(response.resultFilterEnabled()).isFalse();
        assertThat(response.judgmentAvailability()).isEqualTo("NOT_EVALUATED");
    }

    @Test
    void unsupportedNoticeDoesNotMakeCompleteRequestFailurePartial() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00"),
            notice("B", "2026-11-10T18:00")));
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of(
            Judgment.withoutResult("VA", Status.FAILED),
            Judgment.withoutResult("VB", Status.NOT_SUPPORTED)));
        assertThat(service.findNotices(NoticeSearchServiceRequest.empty(), 1L).judgmentAvailability())
            .isEqualTo("FAILED");
    }

    @Test
    void closedWindowUsesKstCalendarDaysAndDefaultHidesClosed() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("border", "2026-10-03T09:00"),
            notice("old", "2026-10-02T23:59"), notice("open", "2026-11-10T18:00")));
        assertThat(service.findNotices(NoticeSearchServiceRequest.empty(), null).items())
            .extracting(NoticeListResponse.NoticeItem::noticeId).containsExactly("open");
        assertThat(service.findNotices(query(List.of(), true), null).items())
            .extracting(NoticeListResponse.NoticeItem::noticeId).containsExactly("open", "border");
        verifyNoInteractions(judgments);
    }

    @Test
    void userTypeHighlightIsIndependentOfEligibilityAndDeduplicatedByType() {
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00", List.of(
            new NoticeCandidate.Applicant("young-1", "YOUTH", "청년 일반"),
            new NoticeCandidate.Applicant("young-2", "YOUTH", "청년 우선"),
            new NoticeCandidate.Applicant("couple", "NEWLYWED", "신혼부부")))));
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of(
            judged("VA", new Outcome("INELIGIBLE", 0, 1, null), List.of(
                new TrackIdentity("young-1", "MATCH"),
                new TrackIdentity("young-2", "NO_MATCH"),
                new TrackIdentity("couple", "NO_MATCH")))));
        List<NoticeListResponse.ApplicantChip> chips = service.findNotices(NoticeSearchServiceRequest.empty(), 1L)
            .items().getFirst().applicantTypes();
        assertThat(chips).hasSize(2);
        assertThat(chips.stream().filter(chip -> chip.code().equals("YOUTH")).findFirst().orElseThrow().matchesUser())
            .isTrue();
        assertThat(chips.stream().filter(chip -> chip.code().equals("NEWLYWED")).findFirst().orElseThrow()
            .matchesUser())
            .isFalse();
        assertThat(chips).allMatch(chip -> !chip.selected());
    }

    private static Judgment judged(String noticeVersionId, Outcome outcome, List<TrackIdentity> tracks) {
        return new Judgment(noticeVersionId, Status.JUDGED, outcome, tracks);
    }

    private static NoticeSearchServiceRequest query(List<String> results, boolean includeClosed) {
        return new NoticeSearchServiceRequest("", List.of(), List.of(), List.of(), List.of(), List.of(), List.of(),
            results, includeClosed, 0);
    }

    @Test
    void publicPageKeepsLatestContractAndSeparateUserChips() {
        when(reader.findRegionCodes(List.of())).thenReturn(List.of());
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00", List.of(
            new NoticeCandidate.Applicant("young", "YOUTH", "청년")))));
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of(
            judged("VA", new Outcome("INELIGIBLE", 0, 2, 3), List.of(new TrackIdentity("young", "MATCH")))));
        NoticePageResponse response = service.findPage(NoticeSearchServiceRequest.empty(), 1L);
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
        assertThat(service.countNotices(NoticeSearchServiceRequest.empty(), 1L).totalCount()).isEqualTo(1);
        verifyNoInteractions(judgments);
    }

    @Test
    void publicRequestFailureHasNoResultAndDisablesFilterOnlyWhenWholeRequestFails() {
        when(reader.findRegionCodes(List.of())).thenReturn(List.of());
        when(reader.findNotices(any())).thenReturn(List.of(notice("A", "2026-11-10T18:00")));
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of(
            Judgment.withoutResult("VA", Status.FAILED)));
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
        assertThat(service.findNotices(NoticeSearchServiceRequest.empty(), null).items()).isEmpty();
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
        NoticePageResponse.Receipt receipt = service.findPage(NoticeSearchServiceRequest.empty(), 1L)
            .items().getFirst().receipt();
        assertThat(receipt.rounds()).extracting(NoticePageResponse.Round::sourceLabel)
            .containsExactly("1순위 청약접수", "2순위 청약접수");
        assertThat(receipt.rounds()).extracting(NoticePageResponse.Round::status).containsExactly("OPEN", "UPCOMING");
        assertThat(receipt.end()).isNotNull().extracting(NoticePageResponse.DateTime::time).isEqualTo("17:00");
    }

    @Test
    void homeCountsMatchListWithoutJudgmentAtReceiptEndBoundary() {
        List<NoticeCandidate> notices = List.of(notice("open", "2026-11-10T18:00"),
            notice("closed", "2026-11-02T12:00"));
        when(reader.findNotices(any())).thenReturn(notices);
        when(reader.findHomeCountCandidates())
            .thenReturn(notices.stream().map(NoticeListServiceTest::toCount).toList());
        NoticeStatusCountResponse counts = service.countNoticesByStatus(List.of());
        assertThat(counts).isEqualTo(new NoticeStatusCountResponse(0, 1, 1));
        verifyNoInteractions(judgments);
        assertThat(service.countNotices(new NoticeSearchRequest(
            List.of("OPEN"), null, null, null, null, null, null, null, null, null).toServiceRequest(), 1L).totalCount())
            .isEqualTo(counts.openCount());
        assertThat(service.countNotices(new NoticeSearchRequest(
            List.of("CLOSED"), null, null, null, null, null, null, null, null, null).toServiceRequest(), 1L)
            .totalCount())
            .isEqualTo(counts.closedCount());
    }

    @Test
    void homeClosedCountKeepsThirtyDayBoundaryAndMatchesRegionalList() {
        NoticeCandidate base = notice("nationwide", "2026-10-20T18:00");
        NoticeCandidate nationwide = new NoticeCandidate(base.noticeId(), base.versionId(), base.title(),
            base.agency(), base.supply(), base.publication(), new RegionCoverage(List.of(), true, false),
            base.recruitment(), base.analysis());
        List<NoticeCandidate> notices = List.of(
            notice("boundary", "2026-10-03T00:00"), notice("expired", "2026-10-02T23:59"),
            notice("open", "2026-11-10T18:00"), nationwide);
        when(reader.findNotices(any())).thenReturn(notices);
        when(reader.findHomeCountCandidates())
            .thenReturn(notices.stream().map(NoticeListServiceTest::toCount).toList());
        when(reader.findRegions()).thenReturn(List.of(
            new NoticeRegionOption("11680", "11000", null, "서울", "강남구"),
            new NoticeRegionOption("41110", "41000", null, "경기", "수원시")));
        for (List<String> regions : List.of(List.<String>of(), List.of("11680"), List.of("41110"),
            List.of("11680", "41110", "11680"))) {
            NoticeStatusCountResponse counts = service.countNoticesByStatus(regions);
            NoticeSearchServiceRequest closed = new NoticeSearchServiceRequest("", List.of(), List.of(), List.of(),
                regions, List.of("CLOSED"), List.of(), List.of(), true, 0);
            assertThat(counts.closedCount()).isEqualTo(service.findNotices(closed, null).totalElements());
            assertThat(counts.closedCount()).isEqualTo(regions.equals(List.of("41110")) ? 1 : 2);
            assertThat(counts.openCount()).isEqualTo(regions.equals(List.of("41110")) ? 0 : 1);
            assertThat(counts.upcomingCount()).isZero();
        }
        verifyNoInteractions(judgments);
    }

    @Test
    void homeIncludesUpcomingAndUnknownLikeListAndCountsStartBoundaryAsOpen() {
        LocalDate noticeDate = LocalDate.parse("2026-11-01");
        LocalDateTime end = LocalDateTime.parse("2026-11-10T18:00");
        ReceiptPeriod upcoming = new ReceiptPeriod(LocalDateTime.parse("2026-11-03T09:00"), end, "", false);
        ReceiptPeriod starting = new ReceiptPeriod(LocalDateTime.parse("2026-11-02T12:00"), end, "", false);
        when(reader.findHomeCountCandidates()).thenReturn(List.of(
            new NoticeCountCandidate(noticeDate, false, List.of(), false, List.of(upcoming)),
            new NoticeCountCandidate(noticeDate, false, List.of(), false, List.of()),
            new NoticeCountCandidate(noticeDate, false, List.of(), false, List.of(starting))));
        assertThat(service.countNoticesByStatus(List.of())).isEqualTo(new NoticeStatusCountResponse(2, 1, 0));
        verifyNoInteractions(judgments);
    }

    @Test
    void homeReturnsZerosForEmptyAndPropagatesReadFailure() {
        when(reader.findHomeCountCandidates()).thenReturn(List.of());
        assertThat(service.countNoticesByStatus(List.of())).isEqualTo(new NoticeStatusCountResponse(0, 0, 0));
        when(reader.findHomeCountCandidates()).thenThrow(new IllegalStateException("database unavailable"));
        assertThatThrownBy(() -> service.countNoticesByStatus(List.of()))
            .isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(judgments);
    }

    @Test
    void homeRejectsNamesAndUnregisteredCodes() {
        assertThatThrownBy(() -> service.countNoticesByStatus(List.of("서울")))
            .isInstanceOf(InvalidNoticeFilterException.class);
        when(reader.findRegions()).thenReturn(List.of());
        assertThatThrownBy(() -> service.countNoticesByStatus(List.of("99999")))
            .isInstanceOf(InvalidNoticeFilterException.class);
        verifyNoInteractions(judgments);
    }

    @Test
    void bookmarkStatusAndRegionFiltersRunBeforePagingAndJudgment() {
        NoticeBookmarkSearchRequest request = new NoticeBookmarkSearchRequest(List.of("OPEN"), List.of("11000"),
            null, null, null, 0, 1);
        NoticeSearchServiceRequest query = request.toServiceRequest();
        List<String> ids = List.of("closed", "outside", "first", "second");
        NoticeCandidate original = notice("outside", "2026-11-10T18:00");
        NoticeCandidate outside = new NoticeCandidate(original.noticeId(), original.versionId(), original.title(),
            original.agency(), original.supply(), original.publication(),
            new RegionCoverage(List.of(new Region("50110", "제주", "제주시")), false, false),
            original.recruitment(), original.analysis());
        when(reader.findRegions()).thenReturn(List.of(new NoticeRegionOption("11000", "11", null, "서울", null)));
        when(bookmarks.findNoticeIds(1L)).thenReturn(ids);
        when(bookmarks.count(1L)).thenReturn(4L);
        when(reader.findNoticesByIds(ids, query)).thenReturn(List.of(notice("second", "2026-11-10T18:00"),
            notice("first", "2026-11-10T18:00"), outside, notice("closed", "2026-09-10T18:00")));
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of());

        NoticeBookmarkPageResponse response = service.findBookmarks(1L, query);

        assertThat(response.totalCount()).isEqualTo(2);
        assertThat(response.bookmarkTotalCount()).isEqualTo(4);
        assertThat(response.hasNext()).isTrue();
        assertThat(response.items()).extracting(NoticePageResponse.Item::noticeId).containsExactly("first");
        verify(judgments).findJudgments(1L, List.of("Vfirst"));
    }

    @Test
    void unfilteredBookmarksKeepOldClosedNoticesAndUnknownReceiptDates() {
        NoticeCandidate closed = notice("closed", "2026-09-10T18:00");
        NoticeCandidate original = notice("unknown", "2026-11-10T18:00");
        Recruitment unknown = new Recruitment(false, List.of(), List.of(), List.of(),
            original.recruitment().amounts());
        NoticeCandidate withoutDates = new NoticeCandidate(original.noticeId(), original.versionId(), original.title(),
            original.agency(), original.supply(), original.publication(), original.regionCoverage(), unknown,
            original.analysis());
        NoticeSearchServiceRequest query = new NoticeBookmarkSearchRequest(null, null, null, null, null, null, null)
            .toServiceRequest();
        List<String> ids = List.of("closed", "unknown");
        when(bookmarks.findNoticeIds(1L)).thenReturn(ids);
        when(bookmarks.count(1L)).thenReturn(2L);
        when(reader.findNoticesByIds(ids, query)).thenReturn(List.of(withoutDates, closed));
        when(judgments.findJudgments(eq(1L), anyList())).thenReturn(List.of());

        NoticeBookmarkPageResponse response = service.findBookmarks(1L, query);

        assertThat(response.totalCount()).isEqualTo(2);
        assertThat(response.items()).extracting(item -> item.receipt().status()).containsExactly("CLOSED", "UPCOMING");
        NoticeSearchServiceRequest upcoming = new NoticeBookmarkSearchRequest(List.of("UPCOMING"), null,
            null, null, null, null, null).toServiceRequest();
        when(reader.findNoticesByIds(ids, upcoming)).thenReturn(List.of(withoutDates, closed));
        assertThat(service.findBookmarks(1L, upcoming).items()).extracting(NoticePageResponse.Item::noticeId)
            .containsExactly("unknown");
    }

    private static NoticeCountCandidate toCount(NoticeCandidate candidate) {
        return new NoticeCountCandidate(candidate.publication().noticeDate(), candidate.publication().canceled(),
            candidate.regionCoverage().regions().stream().map(Region::code).toList(),
            candidate.regionCoverage().nationwide(), candidate.recruitment().periods());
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
