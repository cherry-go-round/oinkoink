package com.oinkoink.domain.notice.detail.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.detail.domain.ConversionEndpoints.Endpoint;

/** -755: 방향별 끝점. 칸 이름이 아니라 기본 보증금과의 크기로 나누고, 월임대료는 같은 칸을 따라간다 */
class ConversionEndpointsTest {

    private static final long BASE = 21_080_000L;

    @Test
    void splitRowKeepsBothEndpointsWithTheirRents() {
        ConversionEndpoints endpoints = ConversionEndpoints.from(BASE, 26_080_000L, 64_590L, 4_080_000L, 139_170L);

        assertThat(endpoints.endpointFor(ConversionDirection.DEPOSIT_INCREASE))
            .isEqualTo(new Endpoint(26_080_000L, 64_590L));
        assertThat(endpoints.endpointFor(ConversionDirection.DEPOSIT_DECREASE))
            .isEqualTo(new Endpoint(4_080_000L, 139_170L));
    }

    @Test
    void oldRowWithDecreaseEndInMaxColumnIsReadAsDecrease() {
        ConversionEndpoints endpoints = ConversionEndpoints.from(BASE, 4_080_000L, 139_170L, null, null);

        assertThat(endpoints.increase()).isNull();
        assertThat(endpoints.decrease()).isEqualTo(new Endpoint(4_080_000L, 139_170L));
    }

    @Test
    void sameAsBaseOrMissingMeansNoEndpoint() {
        ConversionEndpoints endpoints = ConversionEndpoints.from(BASE, BASE, 89_590L, null, null);

        assertThat(endpoints.endpointFor(ConversionDirection.DEPOSIT_INCREASE)).isNull();
        assertThat(endpoints.endpointFor(ConversionDirection.DEPOSIT_DECREASE)).isNull();
        assertThat(endpoints.endpointFor(ConversionDirection.UNSUPPORTED)).isNull();
    }
}
