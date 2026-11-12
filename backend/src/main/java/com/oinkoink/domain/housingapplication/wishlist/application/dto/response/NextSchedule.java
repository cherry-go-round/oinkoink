package com.oinkoink.domain.housingapplication.wishlist.application.dto.response;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule;

/**
 * 저장한 주택의 다음 접수 일정(F6). 내 신청 목록의 다음 일정과 모양이 같다.
 *
 * @param point 기간 일정이면 END, 하루짜리면 null
 * @param dateStatus FIXED·TBD·INDIVIDUAL_NOTICE. 확정이 아니면 date·time이 null
 * @param time HH:mm
 */
public record NextSchedule(
    String event,
    @Nullable String point,
    String sourceLabel,
    String dateStatus,
    @Nullable LocalDate date,
    @Nullable String time) {

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    /** 고른 일정을 응답 모양으로 바꾼다 */
    public static NextSchedule of(NextScheduleRule.NextSchedule schedule) {
        LocalTime time = schedule.time();
        return new NextSchedule(schedule.event(), schedule.point(), schedule.sourceLabel(), schedule.dateStatus(),
            schedule.date(), time == null ? null : time.format(TIME));
    }
}
