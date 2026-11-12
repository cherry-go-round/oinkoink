package com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Objects;

import org.jspecify.annotations.Nullable;

/**
 * 신청 흐름·다음 일정을 정할 때 읽는 공고 일정 한 건. 공고 기재 순서대로 넘긴다.
 *
 * @param trackId 신청 구분 일정이면 그 id, 공고 공통이면 null
 * @param dateStatus FIXED·TBD·INDIVIDUAL_NOTICE
 */
public record ScheduleEntry(
    String event,
    @Nullable String trackId,
    String dateStatus,
    @Nullable LocalDate startDate,
    @Nullable LocalTime startTime,
    @Nullable LocalDate endDate,
    @Nullable LocalTime endTime,
    String sourceLabel) {

    boolean fixed() {
        return "FIXED".equals(dateStatus);
    }

    /** 시작과 끝이 다른 기간 일정인지. 공고 일정 달력(A21)과 같은 기준이다. */
    boolean period() {
        return startDate != null && endDate != null
            && (!startDate.equals(endDate) || !Objects.equals(startTime, endTime));
    }

    /** 확정 날짜가 오늘(KST)보다 앞이면 지난 일정이다. 날짜가 없으면 지나지 않은 것으로 본다. */
    public boolean passed(LocalDate today) {
        LocalDate last = endDate != null ? endDate : startDate;
        return fixed() && last != null && last.isBefore(today);
    }
}
