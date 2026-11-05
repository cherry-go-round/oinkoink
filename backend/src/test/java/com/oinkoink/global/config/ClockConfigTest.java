package com.oinkoink.global.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.oinkoink.global.util.TimeZones;

/**
 * 서비스가 시간대를 다시 지정하지 않으므로 KST 날짜 판단은 이 시계에 달려 있다.
 */
class ClockConfigTest {

    @Test
    void clockUsesKst() {
        assertThat(new ClockConfig().clock().getZone()).isEqualTo(TimeZones.KST);
    }

}
