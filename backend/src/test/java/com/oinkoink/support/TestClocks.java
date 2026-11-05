package com.oinkoink.support;

import java.time.Clock;
import java.time.Instant;

import com.oinkoink.global.util.TimeZones;

/**
 * Spring 컨텍스트 없이 만드는 테스트의 시계. 제품 코드의 Clock 빈처럼 KST 시계를 돌려준다.
 */
public final class TestClocks {

    /** 시각이 결과에 영향을 주지 않는 테스트에 넘긴다. */
    public static final Clock DEFAULT = fixedAt(Instant.parse("2026-11-05T01:00:00Z"));

    private TestClocks() {
    }

    public static Clock fixedAt(Instant instant) {
        return Clock.fixed(instant, TimeZones.KST);
    }

}
