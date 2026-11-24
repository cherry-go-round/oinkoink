package com.oinkoink.domain.notice.search.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.notice.bookmark.application.dto.response.NoticeBookmarkPageResponse;
import com.oinkoink.domain.notice.bookmark.infrastructure.NoticeBookmarkRepository;
import com.oinkoink.domain.notice.detail.application.exception.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.schedule.domain.ReceiptPeriod;
import com.oinkoink.domain.notice.schedule.domain.ReceiptStatus;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.Analysis;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.Publication;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.Recruitment;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.RegionCoverage;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.SupplyClassification;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Judgment;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Status;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.TrackIdentity;
import com.oinkoink.domain.notice.search.application.NoticeListQueryRepository.NoticeCountCandidate;
import com.oinkoink.domain.notice.search.application.dto.request.NoticeSearchServiceRequest;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeCountResponse;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.ApplicantChip;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.FilterContext;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.NoticeItem;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeStatusCountResponse;
import com.oinkoink.domain.notice.search.domain.RecruitmentStatus;
import com.oinkoink.domain.notice.search.domain.RegionSelection;

@Service
public class NoticeListService {

    private static final int PAGE_SIZE = 20;
    private static final List<String> RESULTS = List.of("ELIGIBLE", "INELIGIBLE", "NEEDS_INPUT", "NEEDS_REVIEW",
        "NO_RESULT");
    /** 필터로 받는 표시 유형. 화면의 선택지 목록은 FE가 갖고 있어, 코드를 더하면 FE의 목록도 함께 고친다. */
    private static final Set<String> DISPLAY_TYPE_CODES = Set.of("NATIONAL", "PERMANENT", "HAPPY", "INTEGRATED",
        "PURCHASE", "JEONSE_LEASE", "PUBLIC", "LONG_JEONSE");
    private static final Set<String> RESULT_CODES = Set.copyOf(RESULTS);
    private static final Set<String> STATUS_CODES = Set.copyOf(statusValues());
    /** 필터로 받는 신청자 유형. GENERAL·OTHER는 필터 대상이 아니다. */
    private static final Set<String> APPLICANTS = Set.of("YOUTH", "STUDENT", "JOB_SEEKER", "NEWLYWED",
        "SINGLE_PARENT", "ELDERLY");

    private final NoticeListQueryRepository noticeListQueryRepository;
    private final NoticeJudgmentPort judgmentPort;
    private final Clock clock;
    private final NoticeBookmarkRepository bookmarkRepository;

    public NoticeListService(NoticeListQueryRepository noticeListQueryRepository, NoticeJudgmentPort judgmentPort,
        Clock clock, NoticeBookmarkRepository bookmarkRepository) {
        this.noticeListQueryRepository = noticeListQueryRepository;
        this.judgmentPort = judgmentPort;
        this.clock = clock;
        this.bookmarkRepository = bookmarkRepository;
    }

    public NoticePageResponse findPage(NoticeSearchServiceRequest query, @Nullable Long memberId) {
        NoticeSearchServiceRequest normalized =
            query.withRegions(noticeListQueryRepository.findRegionCodes(query.regions()));
        OffsetDateTime asOf = OffsetDateTime.now(clock);
        NoticeListResponse response = findPageData(normalized, memberId, asOf.toLocalDateTime());
        List<String> ids = response.items().stream().map(NoticeItem::noticeId).toList();
        Set<String> bookmarked = memberId == null ? Set.of()
            : bookmarkRepository.findBookmarkedNoticeIds(memberId, ids);
        return NoticePageAssembler.toResponse(response, asOf, bookmarked);
    }

    /** 북마크된 공고는 일반 목록의 마감 후 노출 제한을 적용하지 않는다. */
    public NoticeBookmarkPageResponse findBookmarks(long memberId, NoticeSearchServiceRequest query) {
        validate(query);
        OffsetDateTime asOf = OffsetDateTime.now(clock);
        List<String> ids = bookmarkRepository.findNoticeIds(memberId);
        Map<String, NoticeCandidate> candidates = noticeListQueryRepository.findNoticesByIds(ids, query).stream()
            .collect(Collectors.toMap(NoticeCandidate::noticeId, candidate -> candidate));
        List<Row> rows = ids.stream().map(candidates::get).filter(Objects::nonNull)
            .map(candidate -> toRow(candidate, asOf.toLocalDateTime()))
            .filter(row -> query.statuses().isEmpty() || query.statuses().contains(row.receipt().status().name()))
            .toList();
        List<Row> filtered = filterByRegions(rows, query);
        List<Row> pageRows = page(filtered, query.page(), query.size());
        Map<String, Judgment> judgments = findJudgments(pageRows, memberId);
        List<NoticeItem> items = pageRows.stream()
            .map(row -> toNoticeItem(row, query, asOf.toLocalDate(), judgments)).toList();
        NoticeListResponse response = new NoticeListResponse(
            items,
            query.page(),
            query.size(),
            filtered.size(),
            ((long) query.page() + 1) * query.size() < filtered.size(),
            0,
            "NOT_EVALUATED",
            false,
            null,
            new FilterContext(query.regions(), query.applicantTypes()));
        return NoticeBookmarkPageResponse.from(NoticePageAssembler.toResponse(response, asOf, Set.copyOf(ids)),
            bookmarkRepository.count(memberId));
    }

    public NoticeCountResponse countNotices(NoticeSearchServiceRequest query, long memberId) {
        NoticeSearchServiceRequest normalized =
            query.withRegions(noticeListQueryRepository.findRegionCodes(query.regions()));
        if (!normalized.results().isEmpty()) {
            return new NoticeCountResponse(findNotices(normalized, memberId).totalElements());
        }
        validate(normalized);
        List<Row> rows = findRows(normalized, LocalDateTime.now(clock));
        return new NoticeCountResponse(filterByRegions(rows, normalized).size());
    }

    /** A20: 같은 후보와 기준 시각으로 집계하며 판정을 호출하지 않는다. */
    public NoticeStatusCountResponse countNoticesByStatus(List<String> regions) {
        if (regions.stream().anyMatch(code -> !code.matches("[0-9]{5}"))) {
            throw new InvalidNoticeFilterException();
        }
        validateRegions(regions);
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        long upcoming = 0;
        long open = 0;
        long closed = 0;
        for (NoticeCountCandidate candidate : noticeListQueryRepository.findHomeCountCandidates()) {
            if (!RegionSelection.matchesAny(regions, candidate.regionCodes(), candidate.nationwide())) {
                continue;
            }
            ReceiptStatus receipt = calculateReceipt(candidate.periods(), candidate.canceled(), now);
            if (!isVisible(receipt, candidate.canceled(), candidate.noticeDate(), true, today)) {
                continue;
            }
            switch (receipt.status()) {
                case BEFORE_RECEIPT, UNKNOWN -> upcoming++;
                case RECEIVING -> open++;
                case CLOSED -> closed++;
            }
        }
        return new NoticeStatusCountResponse(upcoming, open, closed);
    }

    public NoticeListResponse findNotices(NoticeSearchServiceRequest query, @Nullable Long userId) {
        return findPageData(query, userId, LocalDateTime.now(clock));
    }

    private NoticeListResponse findPageData(NoticeSearchServiceRequest query, @Nullable Long userId,
        LocalDateTime now) {
        validate(query);
        List<Row> candidates = findRows(query, now);
        long unknownRegionCount = query.regions().isEmpty() || query.regions().equals(List.of("ALL"))
            ? 0 : countUnknownRegions(candidates);

        List<Row> regionMatched = filterByRegions(candidates, query).stream().sorted(rowOrder()).toList();
        ListJudgments judgments = findListJudgments(regionMatched, query, userId);
        List<Row> filtered = filterByJudgmentResults(regionMatched, query.results(), judgments);

        List<NoticeItem> items = page(filtered, query.page(), query.size()).stream()
            .map(row -> toNoticeItem(row, query, now.toLocalDate(), judgments.summaries())).toList();
        boolean hasNext = ((long)query.page() + 1) * query.size() < filtered.size();

        return new NoticeListResponse(
            items,
            query.page(),
            query.size(),
            filtered.size(),
            hasNext,
            unknownRegionCount,
            judgments.availability(),
            judgments.resultFilterEnabled(),
            judgments.message(),
            new FilterContext(query.regions(), query.applicantTypes()));
    }

    /** -247/-351에서 저장소 없이 선택값을 전달해 재사용할 홈용 지역 필터 계약이다. */
    public List<String> findNoticeVersionIdsByRegions(List<RegionSelection> selections) {
        List<String> codes = selections.stream().map(RegionSelection::regionCode).toList();
        validateRegions(codes);
        return noticeListQueryRepository.findNotices(NoticeSearchServiceRequest.empty()).stream()
            .filter(notice -> matchesRegion(notice, codes)).map(NoticeCandidate::versionId)
            .filter(Objects::nonNull).toList();
    }

    /**
     * 공고 하나의 목록 항목(A14 공고 요약, -299). 노출 범위·필터와 판정 배지는 적용하지 않는다.
     */
    public Optional<NoticeItem> findNoticeItem(String noticeId, LocalDateTime now) {
        return noticeListQueryRepository.findNotice(noticeId)
            .map(notice -> toNoticeItem(toRow(notice, now), NoticeSearchServiceRequest.empty(), now.toLocalDate(),
                Map.of()));
    }

    private List<Row> findRows(NoticeSearchServiceRequest query, LocalDateTime now) {
        return noticeListQueryRepository.findNotices(query).stream()
            .map(notice -> toRow(notice, now))
            .filter(row -> isVisible(row, query.includeClosed(), now.toLocalDate()))
            .filter(row -> query.statuses().isEmpty() || query.statuses().contains(row.receipt().status().name()))
            .toList();
    }

    private static long countUnknownRegions(List<Row> rows) {
        return rows.stream()
            .map(row -> row.notice().regionCoverage())
            .filter(coverage -> coverage.unknownRegion() && coverage.regions().isEmpty() && !coverage.nationwide())
            .count();
    }

    private static List<Row> filterByRegions(List<Row> rows, NoticeSearchServiceRequest query) {
        return rows.stream()
            .filter(row -> query.regionUnknown() ? isUnknownRegion(row.notice())
                : matchesRegion(row.notice(), query.regions()))
            .toList();
    }

    /** 결과 필터가 있으면 전체 후보를 판정해야 총건수와 페이지가 맞는다. 그 외에는 현재 페이지만 판정한다. */
    private ListJudgments findListJudgments(List<Row> rows, NoticeSearchServiceRequest query, @Nullable Long userId) {
        List<Row> targets = query.results().isEmpty() ? page(rows, query.page(), query.size()) : rows;
        Map<String, Judgment> summaries = findJudgments(targets, userId);
        boolean notEvaluated = userId == null || (!summaries.isEmpty() && summaries.values().stream()
            .allMatch(summary -> summary.status() == Status.NOT_EVALUATED));
        if (notEvaluated) {
            return new ListJudgments(summaries, "NOT_EVALUATED", false, "프로필을 등록하면 쓸 수 있어요");
        }
        String availability = judgmentAvailability(rows, summaries);
        if ("FAILED".equals(availability)) {
            return new ListJudgments(summaries, availability, false,
                "판정 결과를 불러오지 못했어요 · 다시 시도");
        }
        return new ListJudgments(summaries, availability, true, null);
    }

    private static List<Row> filterByJudgmentResults(List<Row> rows, List<String> results,
        ListJudgments judgments) {
        if (!judgments.resultFilterEnabled() || results.isEmpty()) {
            return rows;
        }
        return rows.stream()
            .filter(row -> results.contains(result(row, judgments.summaries())))
            .toList();
    }

    private Map<String, Judgment> findJudgments(List<Row> rows, @Nullable Long userId) {
        if (userId == null) {
            return Map.of();
        }
        List<String> ids = rows.stream()
            .filter(row -> !row.notice().publication().canceled())
            .map(row -> row.notice().versionId())
            .filter(Objects::nonNull)
            .toList();
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<String, Judgment> result = new LinkedHashMap<>();
        judgmentPort.findJudgments(userId, ids)
            .forEach(value -> result.put(value.noticeVersionId(), value));
        return result;
    }

    private void validate(NoticeSearchServiceRequest query) {
        if (query.page() < 0 || query.size() < 1 || query.size() > PAGE_SIZE || query.keyword().length() > 200
            || !Set.of("LH", "SH", "GH").containsAll(query.agencies())
            || !DISPLAY_TYPE_CODES.containsAll(query.displayTypes()) || !RESULT_CODES.containsAll(query.results())
            || !STATUS_CODES.containsAll(query.statuses()) || !APPLICANTS.containsAll(query.applicantTypes())) {
            throw new InvalidNoticeFilterException();
        }
        validateRegions(query.regions());
    }

    private void validateRegions(List<String> codes) {
        if (codes.isEmpty() || codes.equals(List.of("ALL"))) {
            return;
        }
        Set<String> known = noticeListQueryRepository.findRegions().stream()
            .map(NoticeRegionOption::code).collect(Collectors.toUnmodifiableSet());
        if (codes.contains("ALL") || !known.containsAll(codes)) {
            throw new InvalidNoticeFilterException();
        }
    }

    private static List<String> statusValues() {
        return Arrays.stream(RecruitmentStatus.values()).map(Enum::name).toList();
    }

    private static boolean matchesRegion(NoticeCandidate notice, List<String> codes) {
        RegionCoverage coverage = notice.regionCoverage();
        List<String> actualCodes = coverage.regions().stream().map(NoticeListResponse.Region::code).toList();
        return RegionSelection.matchesAny(codes, actualCodes, coverage.nationwide());
    }

    private static boolean isUnknownRegion(NoticeCandidate notice) {
        RegionCoverage coverage = notice.regionCoverage();
        return coverage.unknownRegion() && coverage.regions().isEmpty() && !coverage.nationwide();
    }

    private static Row toRow(NoticeCandidate notice, LocalDateTime now) {
        return new Row(notice, calculateReceipt(notice.recruitment().periods(), notice.publication().canceled(), now));
    }

    private static ReceiptStatus calculateReceipt(List<ReceiptPeriod> periods, boolean canceled, LocalDateTime now) {
        ReceiptStatus receipt = ReceiptStatus.calculate(periods, now);
        return canceled ? new ReceiptStatus(RecruitmentStatus.CLOSED, receipt.startsAt(), receipt.endsAt(), "마감")
            : receipt;
    }

    private static boolean isVisible(Row row, boolean includeClosed, LocalDate today) {
        Publication publication = row.notice().publication();
        return isVisible(row.receipt(), publication.canceled(), publication.noticeDate(), includeClosed, today);
    }

    private static boolean isVisible(ReceiptStatus receipt, boolean canceled, @Nullable LocalDate noticeDate,
        boolean includeClosed, LocalDate today) {
        LocalDateTime end = receipt.endsAt();
        if (canceled) {
            return includeClosed && (noticeDate == null || !noticeDate.isBefore(today.minusDays(30)));
        }
        return receipt.status() != RecruitmentStatus.CLOSED || (includeClosed && end != null
            && !end.toLocalDate().isBefore(today.minusDays(30)));
    }

    private static Comparator<Row> rowOrder() {
        return Comparator.comparingInt((Row row) -> switch (row.receipt().status()) {
            case RECEIVING -> 0;
            case BEFORE_RECEIPT, UNKNOWN -> 1;
            case CLOSED -> 2;
        })
            .thenComparing(NoticeListService::sortTime, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(row -> row.notice().publication().firstNoticeDate(),
                Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(row -> row.notice().noticeId());
    }

    private static @Nullable LocalDateTime sortTime(Row row) {
        ReceiptStatus receipt = row.receipt();
        LocalDateTime end = receipt.endsAt();
        return switch (receipt.status()) {
            case BEFORE_RECEIPT -> receipt.startsAt();
            case RECEIVING -> end;
            case CLOSED -> end == null ? null : LocalDateTime.of(9999, 12, 31, 23, 59)
                .minusSeconds(ChronoUnit.SECONDS.between(LocalDateTime.of(1, 1, 1, 0, 0), end));
            case UNKNOWN -> null;
        };
    }

    private static List<Row> page(List<Row> rows, int page, int size) {
        int start = (int)Math.min((long)page * size, rows.size());
        return rows.subList(start, Math.min(start + size, rows.size()));
    }

    private static String result(Row row, Map<String, Judgment> summaries) {
        if ("FAILED".equals(row.notice().analysis().processingStatus())) {
            return "NO_RESULT";
        }
        String versionId = row.notice().versionId();
        Judgment summary = versionId == null ? null : summaries.get(versionId);
        return summary == null || summary.status() != Status.JUDGED || summary.outcome() == null
            ? "NO_RESULT" : summary.outcome().result();
    }

    private static boolean isRequestFailure(Judgment summary) {
        return summary.status() == Status.FAILED;
    }

    private static String judgmentAvailability(List<Row> rows, Map<String, Judgment> summaries) {
        Set<String> analysisFailed = rows.stream()
            .filter(row -> "FAILED".equals(row.notice().analysis().processingStatus()))
            .map(row -> row.notice().versionId()).filter(Objects::nonNull).collect(Collectors.toSet());
        List<Judgment> available = summaries.values().stream()
            .filter(summary -> !analysisFailed.contains(summary.noticeVersionId())).toList();
        long failed = available.stream().filter(NoticeListService::isRequestFailure).count();
        long requested = available.stream()
            .filter(summary -> summary.status() != Status.NOT_SUPPORTED
                && summary.status() != Status.NOT_EVALUATED).count();
        return failed == 0 ? "AVAILABLE" : failed == requested ? "FAILED" : "PARTIAL";
    }

    private static NoticeItem toNoticeItem(Row row, NoticeSearchServiceRequest query, LocalDate today,
        Map<String, Judgment> summaries) {
        NoticeCandidate notice = row.notice();
        SupplyClassification supply = notice.supply();
        Publication publication = notice.publication();
        RegionCoverage coverage = notice.regionCoverage();
        Recruitment recruitment = notice.recruitment();
        Analysis analysis = notice.analysis();
        String versionId = notice.versionId();
        Judgment summary = versionId == null ? null : summaries.get(versionId);
        List<String> badges = new ArrayList<>();
        if (row.receipt().status() == RecruitmentStatus.CLOSED) {
            badges.add("CLOSED");
        }
        if (publication.canceled()) {
            badges.add("CANCELED");
        }
        if (publication.corrected()) {
            badges.add("CORRECTED");
        }
        if (recruitment.firstCome()) {
            badges.add("FIRST_COME");
        }
        if (coverage.nationwide()) {
            badges.add("NATIONWIDE");
        }
        if (supply.displayType() == null || "UNMAPPED".equals(supply.displayType())) {
            badges.add("UNMAPPED");
        }
        if (!analysis.judgmentEnabled()) {
            badges.add("NOT_SUPPORTED");
        } else if ("FAILED".equals(analysis.processingStatus())) {
            badges.add("ANALYSIS_FAILED");
        }
        if (summary != null) {
            switch (summary.status()) {
                case UPDATING -> badges.add(publication.corrected() ? "UPDATING" : "ANALYZING");
                case NOT_SUPPORTED -> {
                    if (!badges.contains("NOT_SUPPORTED")) {
                        badges.add("NOT_SUPPORTED");
                    }
                }
                case FAILED -> {
                    badges.add("REQUEST_FAILED");
                    summary = null;
                }
                default -> { }
            }
        }
        List<ApplicantChip> chips = applicantChips(notice, query, summary);
        LocalDateTime deadline = row.receipt().status() == RecruitmentStatus.BEFORE_RECEIPT
            ? row.receipt().startsAt() : row.receipt().endsAt();
        Long dDay = deadline == null ? null : ChronoUnit.DAYS.between(today, deadline.toLocalDate());
        LocalDate noticeDate = publication.noticeDate();
        String basis = noticeDate == null ? "공고일 기준" : "공고일(" + noticeDate + ") 기준";
        return new NoticeItem(
            notice.noticeId(),
            versionId,
            notice.title().replaceFirst("^\\s*\\[정정공고]\\s*", "").strip(),
            notice.agency(),
            supply.displayType(),
            supply.productKey(),
            supply.supplyTypeName(),
            supply.supplyFrame(),
            regionSummary(notice),
            coverage.regions(),
            row.receipt(),
            dDay,
            badges,
            chips,
            recruitment.recruitmentGroups(),
            recruitment.amounts(),
            noticeDate,
            basis,
            summary,
            analysis.processingStatus(),
            new NoticeListResponse.ListingDetails(recruitment.periods(), recruitment.totalUnits()));
    }

    private static String regionSummary(NoticeCandidate notice) {
        RegionCoverage coverage = notice.regionCoverage();
        if (coverage.nationwide()) {
            return "전국";
        }
        List<String> names = coverage.regions().stream()
            .sorted(Comparator.comparing(NoticeListResponse.Region::code))
            .map(region -> region.district() == null ? region.province() : region.province() + " " + region.district())
            .distinct().toList();
        return names.isEmpty() ? "지역 미확인" : names.getFirst()
            + (names.size() > 1 ? " 외 " + (names.size() - 1) + "곳" : "");
    }

    private static List<ApplicantChip> applicantChips(NoticeCandidate notice, NoticeSearchServiceRequest query,
        @Nullable Judgment summary) {
        Map<String, List<NoticeCandidate.Applicant>> byType = new java.util.TreeMap<>();
        notice.recruitment().applicants().forEach(applicant ->
            byType.computeIfAbsent(applicant.code(), ignored -> new ArrayList<>()).add(applicant));
        List<ApplicantChip> chips = new ArrayList<>();
        byType.forEach((code, applicants) -> chips.add(new ApplicantChip(code, applicantLabel(code),
            query.applicantTypes().contains(code), matchesUser(applicants, summary))));
        return chips;
    }

    private static @Nullable Boolean matchesUser(List<NoticeCandidate.Applicant> applicants,
        @Nullable Judgment summary) {
        if (summary == null || summary.tracks() == null) {
            return null;
        }
        List<TrackIdentity> tracks = summary.tracks();
        List<String> ids = applicants.stream().map(NoticeCandidate.Applicant::applyTrackId).toList();
        List<TrackIdentity> matchingTracks = tracks.stream()
            .filter(track -> ids.contains(track.applyTrackId())).toList();
        if (matchingTracks.stream().anyMatch(track -> "MATCH".equals(track.idStatus()))) {
            return true;
        }
        return matchingTracks.size() == ids.size()
            && matchingTracks.stream().allMatch(track -> "NO_MATCH".equals(track.idStatus())) ? Boolean.FALSE : null;
    }

    private static String applicantLabel(String code) {
        return switch (code) {
            case "YOUTH" -> "청년";
            case "STUDENT" -> "대학생";
            case "JOB_SEEKER" -> "취업준비생";
            case "NEWLYWED" -> "신혼부부";
            case "SINGLE_PARENT" -> "한부모";
            case "ELDERLY" -> "고령자";
            case "GENERAL" -> "일반";
            default -> "기타";
        };
    }

    /** 이번 목록 조회의 판정 결과와 이를 이용할 수 있는 상태. */
    private record ListJudgments(
        Map<String, Judgment> summaries,
        String availability,
        boolean resultFilterEnabled,
        @Nullable String message) {
    }

    private record Row(NoticeCandidate notice, ReceiptStatus receipt) {
    }
}
