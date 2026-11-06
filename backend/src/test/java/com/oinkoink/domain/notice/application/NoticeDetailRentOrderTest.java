package com.oinkoink.domain.notice.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.application.RentApplicabilityService;
import com.oinkoink.domain.judgment.application.RentApplicabilityService.RentApplicability;
import com.oinkoink.domain.judgment.application.dto.response.AssessmentCondition.MissingField;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.RentAmounts;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.RentAttachment;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.RentCondition;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.SupportingObjects;
import com.oinkoink.domain.notice.application.dto.response.RentConditionsResponse.Row;
import com.oinkoink.support.TestClocks;

/**
 * A17 정렬(나에게 맞는 행 → 모름 → 맞지 않는 행)과 해당 여부·모르는 칸 옮기기(-299). 판정 기록은 가짜다.
 */
class NoticeDetailRentOrderTest {

    private static final long MEMBER_ID = 7L;
    private static final long VERSION_ID = 10L;

    private final NoticeQueryRepository noticeQuery = mock(NoticeQueryRepository.class);
    private final RentApplicabilityService applicabilityService = mock(RentApplicabilityService.class);
    private final NoticeDetailService service = new NoticeDetailService(noticeQuery, mock(NoticeListService.class),
        applicabilityService, TestClocks.DEFAULT);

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
        when(applicabilityService.findRentApplicability(MEMBER_ID, VERSION_ID, 0)).thenReturn(Map.of(
            "RC-income-present", new RentApplicability("FALSE", List.of()),
            "RC-income-none", new RentApplicability("TRUE", List.of()),
            "RC-rank1", new RentApplicability("UNKNOWN", List.of(income))));

        List<Row> rows = service.getRentConditions(MEMBER_ID, "N-1", null, null).rows();

        assertThat(rows).extracting(Row::rentConditionId)
            .containsExactly("RC-income-none", "RC-all", "RC-rank1", "RC-income-present");
        assertThat(rows.get(1).condition()).isNull();
        assertThat(rows.get(2).condition()).isNotNull();
        assertThat(rows.get(2).condition().appliesToMe()).isEqualTo("UNKNOWN");
        assertThat(rows.get(2).condition().missingFields()).containsExactly(income);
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
                null),
            LocalDate.of(2026, 10, 2),
            null);
    }
}
