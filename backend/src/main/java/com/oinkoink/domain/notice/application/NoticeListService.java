package com.oinkoink.domain.notice.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.application.NoticeJudgmentService;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentFailureReason;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentSummary;
import com.oinkoink.domain.judgment.infrastructure.client.dto.TrackSummary;
import com.oinkoink.domain.notice.application.NoticeFilterOptions.Product;
import com.oinkoink.domain.notice.application.NoticeFilterOptions.RegionOption;
import com.oinkoink.domain.notice.application.NoticeFilterOptions.SupplyType;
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
        "NONE");
    private static final Set<String> DISPLAY_TYPE_CODES = Set.copyOf(DISPLAY_TYPES);
    private static final Set<String> RESULT_CODES = Set.copyOf(RESULTS);
    private static final Set<String> STATUS_CODES = Set.copyOf(statusValues());
    private static final Set<String> APPLICANTS = Set.of("YOUTH", "STUDENT", "JOB_SEEKER", "NEWLYWED",
        "SINGLE_PARENT", "ELDERLY", "GENERAL", "OTHER");

    private final NoticeListReader reader;
    private final NoticeJudgmentService judgmentService;
    private final Clock clock;

    public NoticeListService(NoticeListReader reader, NoticeJudgmentService judgmentService, Clock clock) {
        this.reader = reader;
        this.judgmentService = judgmentService;
        this.clock = clock;
    }

    public NoticeListResponse findNotices(NoticeSearchQuery query, @Nullable String userId) {
        validate(query);
        LocalDateTime now = LocalDateTime.now(clock.withZone(SEOUL));
        List<Row> candidates = findRows(query, now);
        long unknownRegionCount = countUnknownRegions(candidates);

        List<Row> regionMatched = filterByRegions(candidates, query.regions());
        ListJudgments judgments = findListJudgments(regionMatched, query, userId);
        List<Row> filtered = filterByJudgmentResults(regionMatched, query.results(), judgments);

        List<Card> cards = page(filtered, query.page()).stream()
            .map(row -> toCard(row, query, now.toLocalDate(), judgments.summaries())).toList();
        boolean hasNext = ((long)query.page() + 1) * PAGE_SIZE < filtered.size();

        return new NoticeListResponse(
            cards,
            query.page(),
            PAGE_SIZE,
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

    public NoticeFilterOptions findFilterOptions() {
        List<NoticeCandidate> notices = reader.findNotices(NoticeSearchQuery.empty());
        Map<String, Map<String, Product>> products = new HashMap<>();
        for (NoticeCandidate notice : notices) {
            SupplyClassification supply = notice.supply();
            String displayType = supply.displayType();
            String productKey = supply.productKey();
            String name = supply.supplyTypeName();
            if (displayType != null && productKey != null && name != null && DISPLAY_TYPE_CODES.contains(displayType)) {
                products.computeIfAbsent(displayType, ignored -> new java.util.TreeMap<>())
                    .put(productKey, new Product(productKey, name));
            }
        }
        List<SupplyType> supplyTypes = DISPLAY_TYPES.stream().filter(products::containsKey)
            .map(code -> new SupplyType(code, List.copyOf(products.getOrDefault(code, Map.of()).values()))).toList();
        return new NoticeFilterOptions(notices.stream().map(NoticeCandidate::agency).distinct().sorted().toList(),
            supplyTypes, reader.findRegions(), statusValues(), notices.stream()
                .flatMap(notice -> notice.recruitment().applicants().stream()).map(NoticeCandidate.Applicant::code)
                .distinct().sorted().toList(), RESULTS);
    }

    private List<Row> findRows(NoticeSearchQuery query, LocalDateTime now) {
        return reader.findNotices(query).stream()
            .map(notice -> new Row(notice, ReceiptStatus.calculate(notice.recruitment().periods(), now)))
            .filter(row -> isVisible(row.receipt(), query.includeClosed(), now.toLocalDate()))
            .filter(row -> query.statuses().isEmpty() || query.statuses().contains(row.receipt().status().name()))
            .toList();
    }

    private static long countUnknownRegions(List<Row> rows) {
        return rows.stream()
            .map(row -> row.notice().regionCoverage())
            .filter(coverage -> coverage.unknownRegion() && coverage.regions().isEmpty() && !coverage.nationwide())
            .count();
    }

    private static List<Row> filterByRegions(List<Row> rows, List<String> regions) {
        return rows.stream()
            .filter(row -> matchesRegion(row.notice(), regions))
            .sorted(rowOrder())
            .toList();
    }

    /** 결과 필터가 있으면 전체 후보를 판정해야 총건수와 페이지가 맞는다. 그 외에는 현재 페이지만 판정한다. */
    private ListJudgments findListJudgments(List<Row> rows, NoticeSearchQuery query, @Nullable String userId) {
        List<Row> targets = query.results().isEmpty() ? page(rows, query.page()) : rows;
        Map<String, NoticeJudgmentSummary> summaries = findJudgments(targets, userId);
        boolean notEvaluated = userId == null || (!summaries.isEmpty() && summaries.values().stream()
            .allMatch(summary -> summary.judgmentStatus() == JudgmentStatus.NOT_EVALUATED));
        if (notEvaluated) {
            return new ListJudgments(summaries, "NOT_EVALUATED", false, "프로필을 등록하면 쓸 수 있어요");
        }
        if (summaries.values().stream().anyMatch(NoticeListService::isRequestFailure)) {
            return new ListJudgments(summaries, judgmentAvailability(summaries), false,
                "판정 결과를 불러오지 못했어요 · 다시 시도");
        }
        return new ListJudgments(summaries, judgmentAvailability(summaries), true, null);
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

    private Map<String, NoticeJudgmentSummary> findJudgments(List<Row> rows, @Nullable String userId) {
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
        if (query.page() < 0 || query.keyword().length() > 200
            || !Set.of("LH", "SH", "GH", "iH").containsAll(query.agencies())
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
            .map(RegionOption::code).collect(Collectors.toUnmodifiableSet());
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

    private static boolean isVisible(ReceiptStatus receipt, boolean includeClosed, LocalDate today) {
        LocalDateTime end = receipt.endsAt();
        return receipt.status() != RecruitmentStatus.CLOSED || (includeClosed && end != null
            && !end.toLocalDate().isBefore(today.minusDays(30)));
    }

    private static Comparator<Row> rowOrder() {
        return Comparator.comparingInt((Row row) -> row.receipt().status().ordinal())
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

    private static List<Row> page(List<Row> rows, int page) {
        int start = (int)Math.min((long)page * PAGE_SIZE, rows.size());
        return rows.subList(start, Math.min(start + PAGE_SIZE, rows.size()));
    }

    private static String result(Row row, Map<String, NoticeJudgmentSummary> summaries) {
        String versionId = row.notice().versionId();
        NoticeJudgmentSummary summary = versionId == null ? null : summaries.get(versionId);
        return summary == null || summary.notice() == null ? "NONE" : summary.notice().result();
    }

    private static boolean isRequestFailure(NoticeJudgmentSummary summary) {
        return summary.judgmentStatus() == JudgmentStatus.FAILED
            && summary.failureReason() != JudgmentFailureReason.JUDGMENT_ERROR;
    }

    private static String judgmentAvailability(Map<String, NoticeJudgmentSummary> summaries) {
        long failed = summaries.values().stream().filter(NoticeListService::isRequestFailure).count();
        long requested = summaries.values().stream()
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
                    if (!isRequestFailure(summary)) {
                        if (!badges.contains("ANALYSIS_FAILED")) {
                            badges.add("ANALYSIS_FAILED");
                        }
                    }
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
            analysis.processingStatus());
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
