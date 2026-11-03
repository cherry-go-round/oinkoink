package com.oinkoink.domain.notice.domain;

import java.math.BigDecimal;
import java.util.List;

import org.jspecify.annotations.Nullable;

/** 추출한 방향별 전환 기준. 원문 산식과 대상 제한은 실행하지 않는다. */
public record DepositConversionRule(
    String conversionRuleId, String targetKind, String targetRef, String appliesIfKey,
    String direction, @Nullable BigDecimal annualRate, @Nullable Long stepAmount,
    @Nullable Limit limit, @Nullable Long rentFloor, boolean restricted,
    @Nullable String formulaText, String rounding, List<String> evidenceClauseIds) {

    public record Limit(String kind, String value) {
    }
}
