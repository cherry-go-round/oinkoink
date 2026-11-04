package com.oinkoink.domain.notice.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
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

import com.oinkoink.domain.judgment.application.NoticeJudgmentService;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentSummary;
import com.oinkoink.domain.judgment.infrastructure.client.dto.TrackSummary;
import com.oinkoink.domain.notice.application.NoticeListResponse.ApplicantChip;
import com.oinkoink.domain.notice.application.NoticeListResponse.Card;
import com.oinkoink.domain.notice.application.NoticeListResponse.FilterContext;
import com.oinkoink.domain.notice.domain.ReceiptStatus;
import com.oinkoink.domain.notice.domain.RecruitmentStatus;
import com.oinkoink.domain.notice.domain.RegionSelection;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.Analysis;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.Publication;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.Recruitment;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.RegionCoverage;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.SupplyClassification;
import com.oinkoink.domain.notice.infrastructure.NoticeListReader;

@Service
public class NoticeListService {

    private static final int PAGE_SIZE = 20;
    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final List<String> DISPLAY_TYPES = List.of("NATIONAL", "PERMANENT", "HAPPY", "INTEGRATED",
        "PURCHASE", "JEONSE_LEASE", "PUBLIC", "LONG_JEONSE");
    private static final List<String> RESULTS = List.of("ELIGIBLE", "INELIGIBLE", "NEEDS_INPUT", "NEEDS_REVIEW",
        "NO_RESULT");
    private static final Set<String> DISPLAY_TYPE_CODES = Set.copyOf(DISPLAY_TYPES);
    private static final Set<String> RESULT_CODES = Set.copyOf(RESULTS);
    private static final Set<String> STATUS_CODES = Set.copyOf(statusValues());
    private static final List<String> APPLICANT_ORDER = List.of("YOUTH", "STUDENT", "JOB_SEEKER", "NEWLYWED",
        "SINGLE_PARENT", "ELDERLY");
    private static final Set<String> APPLICANTS = Set.copyOf(APPLICANT_ORDER);

    private final NoticeListReader reader;
    private final NoticeJudgmentService judgmentService;
    private final Clock clock;

    public NoticeListService(NoticeListReader reader, NoticeJudgmentService judgmentService, Clock clock) {
        this.reader = reader;
        this.judgmentService = judgmentService;
        this.clock = clock;
    }

    public NoticePageResponse findPage(NoticeSearchQuery query, long memberId) {
        NoticeSearchQuery normalized = query.withRegions(reader.findRegionCodes(query.regions()));
        OffsetDateTime asOf = OffsetDateTime.now(clock.withZone(SEOUL));
        return NoticePageAssembler.toResponse(findPageData(normalized, memberId, asOf.toLocalDateTime()), asOf);
    }

    public NoticeCountResponse countNotices(NoticeSearchQuery query, long memberId) {
        NoticeSearchQuery normalized = query.withRegions(reader.findRegionCodes(query.regions()));
        if (!normalized.results().isEmpty()) {
            return new NoticeCountResponse(findNotices(normalized, memberId).totalElements());
        }
        validate(normalized);
        List<Row> rows = findRows(normalized, LocalDateTime.now(clock.withZone(SEOUL)));
        return new NoticeCountResponse(filterByRegions(rows, normalized).size());
    }

    /** A20: 같은 후보와 기준 시각으로 집계하며 판정을 호출하지 않는다. */
    public HomeNoticeCountResponse countHomeNotices(List<String> regions) {
        if (regions.stream().anyMatch(code -> !code.matches("[0-9]{5}"))) {
            throw new InvalidNoticeFilterException();
        }
        NoticeSearchQuery query = new NoticeSearchQuery("", List.of(), List.of(), List.of(), regions, List.of(),
            List.of(), List.of(), true, 0);
        validate(query);
        List<Row> rows = filterByRegions(findRows(query, LocalDateTime.now(clock.withZone(SEOUL))), query);
        long upcoming = rows.stream().filter(row -> row.receipt().status() == RecruitmentStatus.BEFORE_RECEIPT
            || row.receipt().status() == RecruitmentStatus.UNKNOWN).count();
        long open = rows.stream().filter(row -> row.receipt().status() == RecruitmentStatus.RECEIVING).count();
        long closed = rows.stream().filter(row -> row.receipt().status() == RecruitmentStatus.CLOSED).count();
        return new HomeNoticeCountResponse(upcoming, open, closed);
    }

    public NoticeFilterChoices findFilterChoices() {
        NoticeSearchQuery all = new NoticeSearchQuery("", List.of(), List.of(), List.of(), List.of(), List.of(),
            List.of(), List.of(), true, 0);
        List<Row> rows = findRows(all, LocalDateTime.now(clock.withZone(SEOUL)));
        List<@Nullable String> displayTypes = rows.stream()
            .<@Nullable String>map(row -> row.notice().supply().displayType()).toList();
        List<String> applicants = rows.stream().flatMap(row -> row.notice().recruitment().applicants().stream())
            .map(NoticeCandidate.Applicant::code).toList();
        return new NoticeFilterChoices(rows.stream().map(row -> row.notice().agency()).distinct().sorted().toList(),
            DISPLAY_TYPES.stream().filter(displayTypes::contains).toList(),
            APPLICANT_ORDER.stream().filter(applicants::contains).toList());
    }

    public NoticeListResponse findNotices(NoticeSearchQuery query, @Nullable Long userId) {
        return findPageData(query, userId, LocalDateTime.now(clock.withZone(SEOUL)));
    }

    private NoticeListResponse findPageData(NoticeSearchQuery query, @Nullable Long userId, LocalDateTime now) {
        validate(query);
        List<Row> candidates = findRows(query, now);
        long unknownRegionCount = query.regions().isEmpty() || query.regions().equals(List.of("ALL"))
            ? 0 : countUnknownRegions(candidates);

        List<Row> regionMatched = filterByRegions(candidates, query);
        ListJudgments judgments = findListJudgments(regionMatched, query, userId);
        List<Row> filtered = filterByJudgmentResults(regionMatched, query.results(), judgments);

        List<Card> cards = page(filtered, query.page(), query.size()).stream()
            .map(row -> toCard(row, query, now.toLocalDate(), judgments.summaries())).toList();
        boolean hasNext = ((long)query.page() + 1) * query.size() < filtered.size();

        return new NoticeListResponse(
            cards,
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
        return reader.findNotices(NoticeSearchQuery.empty()).stream()
            .filter(notice -> matchesRegion(notice, codes)).map(NoticeCandidate::versionId)
            .filter(Objects::nonNull).toList();
    }

    /**
     * 공고 하나의 목록 카드(A14 공고 요약, -299). 노출 범위·필터와 판정 배지는 적용하지 않는다.
     */
    Optional<Card> findCard(String noticeId, LocalDateTime now) {
        return reader.findNotice(noticeId)
            .map(notice -> toCard(toRow(notice, now), NoticeSearchQuery.empty(), now.toLocalDate(), Map.of()));
    }

    private List<Row> findRows(NoticeSearchQuery query, LocalDateTime now) {
        return reader.findNotices(query).stream()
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

    private static List<Row> filterByRegions(List<Row> rows, NoticeSearchQuery query) {
        return rows.stream()
            .filter(row -> query.regionUnknown() ? isUnknownRegion(row.notice())
                : matchesRegion(row.notice(), query.regions()))
            .sorted(rowOrder())
            .toList();
    }

    /** 결과 필터가 있으면 전체 후보를 판정해야 총건수와 페이지가 맞는다. 그 외에는 현재 페이지만 판정한다. */
    private ListJudgments findListJudgments(List<Row> rows, NoticeSearchQuery query, @Nullable Long userId) {
        List<Row> targets = query.results().isEmpty() ? page(rows, query.page(), query.size()) : rows;
        Map<String, NoticeJudgmentSummary> summaries = findJudgments(targets, userId);
        boolean notEvaluated = userId == null || (!summaries.isEmpty() && summaries.values().stream()
            .allMatch(summary -> summary.judgmentStatus() == JudgmentStatus.NOT_EVALUATED));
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

    private Map<String, NoticeJudgmentSummary> findJudgments(List<Row> rows, @Nullable Long userId) {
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
        Map<String, NoticeJudgmentSummary> result = new LinkedHashMap<>();
        judgmentService.findNoticeJudgmentSummaries(userId, ids)
            .forEach(value -> result.put(value.noticeVersionId(), value));
        return result;
    }

    private void validate(NoticeSearchQuery query) {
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
        Set<String> known = reader.findRegions().stream()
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
        ReceiptStatus receipt = ReceiptStatus.calculate(notice.recruitment().periods(), now);
        if (notice.publication().canceled()) {
            receipt = new ReceiptStatus(RecruitmentStatus.CLOSED, receipt.startsAt(), receipt.endsAt(), "마감");
        }
        return new Row(notice, receipt);
    }

    private static boolean isVisible(Row row, boolean includeClosed, LocalDate today) {
        ReceiptStatus receipt = row.receipt();
        LocalDateTime end = receipt.endsAt();
        if (row.notice().publication().canceled()) {
            LocalDate noticeDate = row.notice().publication().noticeDate();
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

    private static String result(Row row, Map<String, NoticeJudgmentSummary> summaries) {
        if ("FAILED".equals(row.notice().analysis().processingStatus())) {
            return "NO_RESULT";
        }
        String versionId = row.notice().versionId();
        NoticeJudgmentSummary summary = versionId == null ? null : summaries.get(versionId);
        return summary == null || summary.judgmentStatus() != JudgmentStatus.JUDGED || summary.notice() == null
            ? "NO_RESULT" : summary.notice().result();
    }

    private static boolean isRequestFailure(NoticeJudgmentSummary summary) {
        return summary.judgmentStatus() == JudgmentStatus.FAILED;
    }

    private static String judgmentAvailability(List<Row> rows, Map<String, NoticeJudgmentSummary> summaries) {
        Set<String> analysisFailed = rows.stream()
            .filter(row -> "FAILED".equals(row.notice().analysis().processingStatus()))
            .map(row -> row.notice().versionId()).filter(Objects::nonNull).collect(Collectors.toSet());
        List<NoticeJudgmentSummary> available = summaries.values().stream()
            .filter(summary -> !analysisFailed.contains(summary.noticeVersionId())).toList();
        long failed = available.stream().filter(NoticeListService::isRequestFailure).count();
        long requested = available.stream()
            .filter(summary -> summary.judgmentStatus() != JudgmentStatus.NOT_SUPPORTED
                && summary.judgmentStatus() != JudgmentStatus.NOT_EVALUATED).count();
        return failed == 0 ? "AVAILABLE" : failed == requested ? "FAILED" : "PARTIAL";
    }

    private static Card toCard(Row row, NoticeSearchQuery query, LocalDate today,
        Map<String, NoticeJudgmentSummary> summaries) {
        NoticeCandidate notice = row.notice();
        SupplyClassification supply = notice.supply();
        Publication publication = notice.publication();
        RegionCoverage coverage = notice.regionCoverage();
        Recruitment recruitment = notice.recruitment();
        Analysis analysis = notice.analysis();
        String versionId = notice.versionId();
        NoticeJudgmentSummary summary = versionId == null ? null : summaries.get(versionId);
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
            switch (summary.judgmentStatus()) {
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
        return new Card(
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

    private static List<ApplicantChip> applicantChips(NoticeCandidate notice, NoticeSearchQuery query,
        @Nullable NoticeJudgmentSummary summary) {
        Map<String, List<NoticeCandidate.Applicant>> byType = new java.util.TreeMap<>();
        notice.recruitment().applicants().forEach(applicant ->
            byType.computeIfAbsent(applicant.code(), ignored -> new ArrayList<>()).add(applicant));
        List<ApplicantChip> chips = new ArrayList<>();
        byType.forEach((code, applicants) -> chips.add(new ApplicantChip(code, applicantLabel(code),
            query.applicantTypes().contains(code), matchesUser(applicants, summary))));
        return chips;
    }

    private static @Nullable Boolean matchesUser(List<NoticeCandidate.Applicant> applicants,
        @Nullable NoticeJudgmentSummary summary) {
        if (summary == null || summary.tracksSummary() == null) {
            return null;
        }
        List<TrackSummary> tracks = summary.tracksSummary();
        List<String> ids = applicants.stream().map(NoticeCandidate.Applicant::applyTrackId).toList();
        List<TrackSummary> matchingTracks = tracks.stream()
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
        Map<String, NoticeJudgmentSummary> summaries,
        String availability,
        boolean resultFilterEnabled,
        @Nullable String message) {
    }

    private record Row(NoticeCandidate notice, ReceiptStatus receipt) {
    }
}
