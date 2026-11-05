package com.oinkoink.global.util;

import java.time.ZoneId;

/**
 * 서비스가 날짜를 판단하는 기준 시간대. 현재 시각은 이 상수가 아니라 주입받은 Clock으로 구한다.
 */
public final class TimeZones {

    /** 애너테이션 값처럼 컴파일 타임 상수가 필요한 곳에서 쓴다. */
    public static final String KST_ID = "Asia/Seoul";

    public static final ZoneId KST = ZoneId.of(KST_ID);

    private TimeZones() {
    }

}
