package com.oinkoink.domain.notice.detail.application.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.detail.domain.DepositConversionCalculator.Base;
import com.oinkoink.domain.notice.detail.domain.DepositConversionCalculator.Step;

public record DepositConversionResponse(String rentConditionId, @Nullable String houseType,
    @Nullable LocalDate noticeDate, String state, @Nullable Base base, List<Direction> directions, List<Step> steps) {

    public record Limit(String kind, Number value) {
    }

    public record Direction(String conversionRuleId, String direction, BigDecimal annualRate, long stepAmount,
        Limit limit, @Nullable Long rentFloor, boolean restricted, @Nullable String formulaText,
        String rounding, int evidenceCount) {
    }
}
