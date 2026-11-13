package com.oinkoink.domain.notice.detail.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.bookmark.infrastructure.NoticeBookmarkRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RentAmounts;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RentAttachment;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RentCondition;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.SupportingObjects;
import com.oinkoink.domain.notice.detail.application.RentApplicabilityPort.Applicability;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.MissingField;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.Row;
import com.oinkoink.domain.notice.search.application.NoticeListService;
import com.oinkoink.support.TestClocks;

/**
 * A17 정렬(나에게 맞는 행 → 모름 → 맞지 않는 행)과 해당 여부·모르는 칸 옮기기(-299). 판정 기록은 가짜다.
 */
class NoticeDetailRentOrderTest {

    private static final long MEMBER_ID = 7L;
    private static final long VERSION_ID = 10L;

    private final NoticeQueryRepository noticeQuery = mock(NoticeQueryRepository.class);
    private final RentApplicabilityPort applicabilityPort = mock(RentApplicabilityPort.class);
    private final NoticeDetailService service = new NoticeDetailService(noticeQuery, mock(NoticeListService.class),
        applicabilityPort, TestClocks.DEFAULT, mock(NoticeBookmarkRepository.class));

    @Test
    void rowsThatApplyToMeComeFirstAndUnknownKeepsMissingFields() {
        when(noticeQuery.findCurrentVersion("N-1")).thenReturn(Optional.of(version()));
        when(noticeQuery.findRentConditions(VERSION_ID, 0)).thenReturn(List.of(
            rent("RC-income-present", "INCOME=PRESENT"),
            rent("RC-income-none", "INCOME=NONE"),
            rent("RC-all", "ALL"),
            rent("RC-rank1", "RANK=1")));
        when(noticeQuery.findSupportingObjects(VERSION_ID, 0))
            .thenReturn(new SupportingObjects(List.of(), List.of(), List.of()));
        MissingField income = new MissingField("monthly_income", "PARENT");
        when(applicabilityPort.findApplicability(MEMBER_ID, VERSION_ID, 0)).thenReturn(Map.of(
            "RC-income-present", new Applicability("FALSE", List.of()),
            "RC-income-none", new Applicability("TRUE", List.of()),
            "RC-rank1", new Applicability("UNKNOWN", List.of(income))));

        List<Row> rows = service.getRentConditions(MEMBER_ID, "N-1", null, null).rows();

        assertThat(rows).extracting(Row::rentConditionId)
            .containsExactly("RC-income-none", "RC-all", "RC-rank1", "RC-income-present");
        assertThat(rows.get(1).condition()).isNull();
        var condition = rows.get(2).condition();
        assertThat(condition).isNotNull();
        assertThat(condition.appliesToMe()).isEqualTo("UNKNOWN");
        assertThat(condition.missingFields()).containsExactly(income);
    }

    private static NoticeVersion version() {
        return new NoticeVersion(1L, "N-1", "https://example.test", VERSION_ID, "NV-1", 1,
            LocalDate.of(2026, 10, 2), 0, "COMPLETE", "ACTIVE", "COMPLETE", "COMPLEX");
    }

    private static RentCondition rent(String id, String appliesIfKey) {
        return new RentCondition(
            id,
            new RentAttachment("HOUSE_TYPE", "RU-1", "29", null, null),
            appliesIfKey,
            new RentAmounts("DEPOSIT_MONTHLY", "PRESENT", null, 1_000_000L, 100_000L, null, null, null, null, null,
                null, null, null),
            LocalDate.of(2026, 10, 2),
            null);
    }
}
