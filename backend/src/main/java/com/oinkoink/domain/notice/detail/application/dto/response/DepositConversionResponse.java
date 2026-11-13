package com.oinkoink.domain.notice.detail.application.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.detail.domain.DepositConversionCalculator.Base;
import com.oinkoink.domain.notice.detail.domain.DepositConversionCalculator.Step;

/**
 * A18 보증금 전환.
 *
 * @param directions 계산한 방향
 * @param incompleteDirections 규칙은 있지만 확정하지 못한 방향 코드(-755). 다른 방향은 그대로 보인다. 없으면 빈 목록
 */
public record DepositConversionResponse(String rentConditionId, @Nullable String houseType,
    @Nullable LocalDate noticeDate, String state, @Nullable Base base, List<Direction> directions, List<Step> steps,
    List<String> incompleteDirections) {

    public record Limit(String kind, Number value) {
    }

    public record Direction(String conversionRuleId, String direction, BigDecimal annualRate, long stepAmount,
        Limit limit, @Nullable Long rentFloor, boolean restricted, @Nullable String formulaText,
        String rounding, int evidenceCount) {
    }
}
