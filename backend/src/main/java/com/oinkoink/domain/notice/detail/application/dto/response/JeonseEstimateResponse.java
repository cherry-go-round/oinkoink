package com.oinkoink.domain.notice.detail.application.dto.response;

import java.math.BigDecimal;

import org.jspecify.annotations.Nullable;

/** A19 금액은 원 단위, 금리는 소수(0.012 = 1.2%). */
public record JeonseEstimateResponse(String state, @Nullable Long supportLimit,
    @Nullable Long supportAmount, @Nullable Long selfPayment, @Nullable BigDecimal interestRate,
    @Nullable Long monthlyRent, @Nullable String rounding, int evidenceCount) {

    public static JeonseEstimateResponse missing() {
        return new JeonseEstimateResponse("CRITERIA_MISSING", null, null, null, null, null, null, 0);
    }
}
