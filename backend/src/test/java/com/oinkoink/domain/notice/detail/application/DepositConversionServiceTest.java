package com.oinkoink.domain.notice.detail.application;

import static com.oinkoink.domain.notice.detail.domain.ConversionDirection.DEPOSIT_DECREASE;
import static com.oinkoink.domain.notice.detail.domain.ConversionDirection.DEPOSIT_INCREASE;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RentAmounts;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RentAttachment;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RentCondition;
import com.oinkoink.domain.notice.detail.application.dto.response.DepositConversionResponse;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.detail.application.exception.RentConditionNotFoundException;
import com.oinkoink.domain.notice.detail.domain.ConversionDirection;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.Limit;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.LimitKind;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.Rounding;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.RoundingPolicy;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.Target;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.TargetKind;

class DepositConversionServiceTest {

    private final NoticeQueryRepository query = mock(NoticeQueryRepository.class);
    private final DepositConversionService service = new DepositConversionService(query);

    @Test
    void missingAmountsTakePriorityAndMissingRulesAreDistinct() {
        setup("NOT_STATED");
        assertThat(service.getConversion("N-1", "RC-1").state()).isEqualTo("NO_BASE_AMOUNT");
        setup("PRESENT");
        assertThat(service.getConversion("N-1", "RC-1").state()).isEqualTo("NO_RULE");
        when(query.findConversionRules(10, 0)).thenReturn(List.of(rule("CR-1", DEPOSIT_INCREASE, null)));
        DepositConversionResponse missing = service.getConversion("N-1", "RC-1");
        assertThat(missing.state()).isEqualTo("RULE_INCOMPLETE");
        assertThat(missing.directions()).isEmpty();
        assertThat(missing.steps()).isEmpty();
    }

    @Test
    void oneDirectionIsAvailableAndEvidenceAndEndpointsAreReturned() {
        setup("PRESENT");
        when(query.findConversionRules(10, 0)).thenReturn(List.of(rule("CR-1", DEPOSIT_INCREASE, 1000000L)));
        DepositConversionResponse result = service.getConversion("N-1", "RC-1");
        assertThat(result.state()).isEqualTo("AVAILABLE");
        assertThat(result.steps()).extracting(step -> step.deposit()).isSorted().doesNotHaveDuplicates();
        assertThat(result.steps().getFirst().deposit()).isEqualTo(10000000);
        assertThat(result.steps().getLast().deposit()).isEqualTo(24400000);
        assertThat(result.directions().getFirst().conversionRuleId()).isEqualTo("CR-1");
        assertThat(result.directions().getFirst().direction()).isEqualTo("DEPOSIT_INCREASE");
        assertThat(result.directions().getFirst().limit().kind()).isEqualTo("RATIO_OF_RENT");
        assertThat(new BigDecimal(result.directions().getFirst().limit().value().toString()))
            .isEqualByComparingTo("0.6");
        assertThat(result.directions().getFirst().rounding()).isEqualTo("FLOOR_WON");
        assertThat(result.directions().getFirst().evidenceCount()).isEqualTo(1);
        assertThat(result.directions().getFirst().restricted()).isTrue();
        assertThat(result.directions().getFirst().formulaText()).isEqualTo("산식 원문");
    }

    @Test
    void samePriorityRulesAndIncompleteSecondDirectionPreventPartialResults() {
        setup("PRESENT");
        when(query.findConversionRules(10, 0)).thenReturn(List.of(
            rule("CR-1", DEPOSIT_INCREASE, 1000000L), rule("CR-2", DEPOSIT_INCREASE, 1000000L)));
        assertThat(service.getConversion("N-1", "RC-1").state()).isEqualTo("RULE_INCOMPLETE");
        when(query.findConversionRules(10, 0)).thenReturn(List.of(
            rule("CR-1", DEPOSIT_INCREASE, 1000000L), rule("CR-2", DEPOSIT_DECREASE, null)));
        assertThat(service.getConversion("N-1", "RC-1").steps()).isEmpty();
        assertThatThrownBy(() -> service.getConversion("N-1", "RC-other"))
            .isInstanceOf(RentConditionNotFoundException.class);
        assertThatThrownBy(() -> service.getConversion("N-other", "RC-1"))
            .isInstanceOf(NoticeDetailNotFoundException.class);
    }

    @Test
    void rowConditionSelectsItsOwnRuleWithoutPersonalJudgment() {
        setup("PRESENT");
        DepositConversionRule common = rule("CR-all", DEPOSIT_INCREASE, 1000000L);
        DepositConversionRule other = new DepositConversionRule("CR-other",
            new Target(TargetKind.HOUSE_TYPE, "26A"), "INCOME=NONE",
            common.direction(), new BigDecimal("0.07"), common.stepAmount(), common.limit(), null,
            false, null, new Rounding("FLOOR_WON", RoundingPolicy.FLOOR_WON),
            List.of());
        when(query.findConversionRules(10, 0)).thenReturn(List.of(common, other));
        assertThat(service.getConversion("N-1", "RC-1").directions().getFirst().conversionRuleId())
            .isEqualTo("CR-all");
        when(query.findConversionRules(10, 0)).thenReturn(List.of(other));
        assertThat(service.getConversion("N-1", "RC-1").state()).isEqualTo("RULE_INCOMPLETE");
    }

    @Test
    void unsupportedDirectionReturnsIncompleteRatherThanFailingTheRequest() {
        setup("PRESENT");
        when(query.findConversionRules(10, 0)).thenReturn(List.of(
            rule("CR-1", ConversionDirection.UNSUPPORTED, 1000000L)));
        DepositConversionResponse result = service.getConversion("N-1", "RC-1");
        assertThat(result.state()).isEqualTo("RULE_INCOMPLETE");
        assertThat(result.directions()).isEmpty();
        assertThat(result.steps()).isEmpty();
    }

    private void setup(String status) {
        when(query.findCurrentVersion("N-1")).thenReturn(Optional.of(new NoticeVersion(1L, "N-1",
            "https://example.test", 10L, "NV-1", 1, LocalDate.of(2026, 10, 2), 0,
            "COMPLETE", "ACTIVE", "COMPLETE", "COMPLEX")));
        when(query.findRentConditions(10, 0)).thenReturn(List.of(new RentCondition("RC-1",
            new RentAttachment("HOUSE_TYPE", "RU-1", "26A", null, null), "ALL",
            new RentAmounts("DEPOSIT_MONTHLY", status, null, 10000000L, 120000L, null,
                null, null, null, null, null), LocalDate.of(2026, 10, 2), null)));
    }

    private static DepositConversionRule rule(String id, ConversionDirection direction,
        @org.jspecify.annotations.Nullable Long unit) {
        return new DepositConversionRule(id, new Target(TargetKind.NOTICE, "NV-1"), "ALL", direction,
            new BigDecimal("0.06"),
            unit, Limit.fromRaw(LimitKind.RATIO_OF_RENT, "0.6"), null, true, "산식 원문",
            new Rounding("FLOOR_WON", RoundingPolicy.FLOOR_WON),
            List.of("C-1", "C-1"));
    }
}
