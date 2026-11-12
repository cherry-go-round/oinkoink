package com.oinkoink.domain.notice.search.application;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.schedule.domain.ReceiptPeriod;
import com.oinkoink.domain.notice.schedule.domain.ReceiptStatus;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Judgment;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Outcome;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Status;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.NoticeItem;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.Assessment;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.DateTime;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.Item;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.Receipt;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.Region;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.RegionSummary;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.ResultFilter;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.Round;
import com.oinkoink.domain.notice.search.domain.RecruitmentStatus;

/** 내부 목록 자료를 FE가 소비하는 A11 계약으로 조립한다. 사용자 판정은 새로 계산하지 않는다. */
public final class NoticePageAssembler {

    private NoticePageAssembler() {
    }

    static NoticePageResponse toResponse(NoticeListResponse response, OffsetDateTime asOf, Set<String> bookmarked) {
        String unavailable = response.resultFilterEnabled() ? null
            : "NOT_EVALUATED".equals(response.judgmentAvailability()) ? "NOT_EVALUATED" : "LOAD_FAILED";
        return new NoticePageResponse(
            asOf,
            response.page(),
            response.size(),
            response.hasNext(),
            response.totalElements(),
            response.unknownRegionCount(),
            new ResultFilter(response.resultFilterEnabled(), unavailable),
            response.items().stream().map(item -> toItem(item, asOf.toLocalDateTime(), bookmarked)).toList());
    }

    private static Item toItem(NoticeItem item, LocalDateTime now, Set<String> bookmarked) {
        List<String> types = item.applicantTypes().stream().map(NoticeListResponse.ApplicantChip::code)
            .filter(code -> !List.of("GENERAL", "OTHER").contains(code)).toList();
        return new Item(
            item.noticeId(),
            item.title(),
            item.agency(),
            item.displayType(),
            item.supplyTypeName(),
            region(item),
            receipt(item, now),
            item.badges().contains("FIRST_COME"),
            item.badges().contains("CANCELED"),
            item.badges().contains("CORRECTED"),
            bookmarked.contains(item.noticeId()),
            types,
            item.applicantTypes(),
            item.details().totalUnits(),
            assessment(item));
    }

    private static @Nullable RegionSummary region(NoticeItem item) {
        return summarizeRegions(item.regions(), item.badges().contains("NATIONWIDE"));
    }

    /**
     * A11 카드와 B8 공고 검색(-406)이 같이 쓰는 지역 요약. 코드순 첫 지역과 나머지 수를 내린다.
     *
     * @return 전국이면 첫 지역 없이 {@code nationwide: true}, 지역을 모르면 null
     */
    public static @Nullable RegionSummary summarizeRegions(List<NoticeListResponse.Region> candidates,
        boolean nationwide) {
        if (nationwide) {
            return new RegionSummary(true, null, 0);
        }
        List<NoticeListResponse.Region> regions = candidates.stream()
            .sorted(Comparator.comparing(NoticeListResponse.Region::code)).toList();
        if (regions.isEmpty()) {
            return null;
        }
        NoticeListResponse.Region first = regions.getFirst();
        return new RegionSummary(false, new Region(first.province(), first.district()), regions.size() - 1);
    }

    /**
     * A11 카드와 A14 공고 요약(-299)이 같이 쓰는 접수 정보.
     */
    public static Receipt receipt(NoticeItem item, LocalDateTime now) {
        List<ReceiptPeriod> periods = item.details().periods();
        ReceiptPeriod first = periods.stream().filter(period -> period.startsAt() != null)
            .min(Comparator.comparing(ReceiptPeriod::startsAt)).orElse(null);
        ReceiptPeriod last = periods.stream().filter(period -> period.endsAt() != null)
            .max(Comparator.comparing(ReceiptPeriod::endsAt)).orElse(null);
        String dateStatus = first != null || last != null ? "FIXED" : periods.stream()
            .map(period -> period.source().dateStatus()).filter(Objects::nonNull).findFirst().orElse(null);
        List<Round> rounds = periods.size() < 2 ? List.of() : periods.stream()
            .map(period -> new Round(period.source().applyTrackId(), period.source().sourceLabel(),
                start(period), end(period), status(ReceiptStatus.calculate(List.of(period), now).status())))
            .toList();
        return new Receipt(status(item.receipt().status()), dateStatus,
            first == null ? null : start(first), last == null ? null : end(last),
            periods.stream().anyMatch(ReceiptPeriod::continuous), rounds);
    }

    private static @Nullable DateTime start(ReceiptPeriod period) {
        return dateTime(period.startsAt(), period.source().hasStartTime(), false);
    }

    private static @Nullable DateTime end(ReceiptPeriod period) {
        return dateTime(period.endsAt(), period.source().hasEndTime(), true);
    }

    private static @Nullable DateTime dateTime(@Nullable LocalDateTime boundary, boolean hasTime, boolean end) {
        if (boundary == null) {
            return null;
        }
        LocalDateTime source = end && !hasTime ? boundary.minusSeconds(1) : boundary;
        return new DateTime(source.toLocalDate(), hasTime ? source.format(DateTimeFormatter.ofPattern("HH:mm")) : null);
    }

    private static String status(RecruitmentStatus status) {
        return switch (status) {
            case BEFORE_RECEIPT, UNKNOWN -> "UPCOMING";
            case RECEIVING -> "OPEN";
            case CLOSED -> "CLOSED";
        };
    }

    private static Assessment assessment(NoticeItem item) {
        if (item.badges().contains("ANALYSIS_FAILED")) {
            return emptyAssessment("FAILED", "ANALYSIS_FAILED");
        }
        Judgment judgment = item.judgment();
        if (judgment == null) {
            if (item.badges().contains("REQUEST_FAILED")) {
                return emptyAssessment("FAILED", "REQUEST_FAILED");
            }
            return emptyAssessment(item.badges().contains("NOT_SUPPORTED") ? "NOT_SUPPORTED" : "NOT_EVALUATED", null);
        }
        Outcome outcome = judgment.outcome();
        if (judgment.status() != Status.JUDGED || outcome == null) {
            return emptyAssessment(judgment.status().name(), null);
        }
        return new Assessment("JUDGED", null, outcome.result(), outcome.bestRank(),
            outcome.eligibleCount(), outcome.totalCount());
    }

    private static Assessment emptyAssessment(String state, @Nullable String reason) {
        return new Assessment(state, reason, null, null, null, null);
    }
}
