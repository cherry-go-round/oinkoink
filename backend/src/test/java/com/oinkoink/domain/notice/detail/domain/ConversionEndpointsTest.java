package com.oinkoink.domain.notice.detail.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** -755: 방향별 끝점. 칸 이름이 아니라 기본 보증금과의 크기로 나눈다 */
class ConversionEndpointsTest {

    private static final long BASE = 21_080_000L;

    @Test
    void splitRowKeepsBothEndpoints() {
        ConversionEndpoints endpoints = ConversionEndpoints.from(BASE, 26_080_000L, 4_080_000L);

        assertThat(endpoints.endpointFor(ConversionDirection.DEPOSIT_INCREASE)).isEqualTo(26_080_000L);
        assertThat(endpoints.endpointFor(ConversionDirection.DEPOSIT_DECREASE)).isEqualTo(4_080_000L);
    }

    @Test
    void oldRowWithDecreaseEndInMaxColumnIsReadAsDecrease() {
        ConversionEndpoints endpoints = ConversionEndpoints.from(BASE, 4_080_000L, null);

        assertThat(endpoints.increaseDeposit()).isNull();
        assertThat(endpoints.decreaseDeposit()).isEqualTo(4_080_000L);
    }

    @Test
    void sameAsBaseOrMissingMeansNoEndpoint() {
        ConversionEndpoints endpoints = ConversionEndpoints.from(BASE, BASE, null);

        assertThat(endpoints.endpointFor(ConversionDirection.DEPOSIT_INCREASE)).isNull();
        assertThat(endpoints.endpointFor(ConversionDirection.DEPOSIT_DECREASE)).isNull();
        assertThat(endpoints.endpointFor(ConversionDirection.UNSUPPORTED)).isNull();
    }
}
