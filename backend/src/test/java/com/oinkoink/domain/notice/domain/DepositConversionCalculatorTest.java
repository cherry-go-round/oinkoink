package com.oinkoink.domain.notice.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.domain.DepositConversionCalculator.Base;
import com.oinkoink.domain.notice.domain.DepositConversionCalculator.Step;
import com.oinkoink.domain.notice.domain.DepositConversionRule.Limit;

class DepositConversionCalculatorTest {

    @Test
    void purchaseIncreaseAndDecreaseUseDifferentRates() {
        Base base = new Base(10000000, 120000);
        assertThat(DepositConversionCalculator.calculateSteps(base,
            rule("DEPOSIT_INCREASE", "0.06", "RATIO_OF_RENT", "0.6", null, "FLOOR_WON"), null))
            .contains(new Step(13000000, 105000));
        assertThat(DepositConversionCalculator.calculateSteps(base,
            rule("DEPOSIT_DECREASE", "0.035", "MONTHS_OF_RENT", "24", null, "FLOOR_WON"), null))
            .contains(new Step(8000000, 125833)).endsWith(new Step(7120000, 128400));
        assertThat(DepositConversionCalculator.calculateSteps(base,
            rule("DEPOSIT_DECREASE", "0.035", "RATIO_OF_DEPOSIT", "0.5", null, "FLOOR_WON"), null))
            .contains(new Step(7000000, 128750));
    }

    @Test
    void tableEndpointIsIncludedEvenOutsideAdjustmentUnit() {
        assertThat(DepositConversionCalculator.calculateSteps(new Base(31200000, 120000),
            rule("DEPOSIT_INCREASE", "0.06", "TABLE", "C-table", null, "FLOOR_WON"), 46800000L))
            .hasSize(16).endsWith(new Step(46800000, 42000));
    }

    @Test
    void floorAppliesBeforeRoundingAndTruncationAppliesToFinalRent() {
        Base base = new Base(10000000, 120000);
        assertThat(DepositConversionCalculator.calculateSteps(base,
            rule("DEPOSIT_INCREASE", "0.06", "RATIO_OF_RENT", "1", 107001L, "FLOOR_WON"), null))
            .endsWith(new Step(12599800, 107001));
        assertThat(DepositConversionCalculator.calculateSteps(base,
            rule("DEPOSIT_DECREASE", "0.035", "RATIO_OF_DEPOSIT", "0.1", null, "ROUND_WON"), null))
            .containsExactly(new Step(9000000, 122917));
    }

    @Test
    void tableAndRatioLimitsBothConstrainTheEndpoint() {
        Base base = new Base(31200000, 120000);
        assertThat(DepositConversionCalculator.calculateSteps(base,
            rule("DEPOSIT_INCREASE", "0.06", "RATIO_OF_RENT", "0.6", null, "FLOOR_WON"), 40000000L))
            .endsWith(new Step(40000000, 76000));
        assertThat(DepositConversionCalculator.calculateSteps(base,
            rule("DEPOSIT_INCREASE", "0.06", "RATIO_OF_RENT", "0.6", null, "FLOOR_WON"), 50000000L))
            .endsWith(new Step(45600000, 48000));
    }

    @Test
    void unknownRoundingAndIncompleteRulesAreRejected() {
        Base base = new Base(10000000, 120000);
        assertThatThrownBy(() -> DepositConversionCalculator.calculateSteps(base,
            rule("DEPOSIT_INCREASE", "0.06", "TABLE", "C-table", null, "FLOOR_WON"), null))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> DepositConversionCalculator.calculateSteps(base,
            rule("DEPOSIT_INCREASE", "0.06", "RATIO_OF_RENT", "0.6", null, "10원 미만 절사"), null))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> DepositConversionCalculator.calculateSteps(base,
            rule("DEPOSIT_INCREASE", "0", "RATIO_OF_RENT", "0.6", null, "FLOOR_WON"), null))
            .isInstanceOf(IllegalArgumentException.class);
    }

    private static DepositConversionRule rule(String direction, String rate, String kind, String value,
        @org.jspecify.annotations.Nullable Long floor, String rounding) {
        return new DepositConversionRule("CR-1", "NOTICE", "NV-1", "ALL", direction,
            new BigDecimal(rate), 1000000L, new Limit(kind, value), floor, false, null, rounding, List.of("C-1"));
    }
}
