package com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

import org.jspecify.annotations.Nullable;

/**
 * 원문 기간을 시작·종료 지점으로 바꾸며 없는 날짜와 시각을 생성하지 않는다.
 *
 * <p>기간이 조회 범위와 겹치면 시작·종료 지점을 범위 밖이어도 원문 날짜 그대로 낸다. 범위를 통째로 걸친 기간도
 * 달력이 그릴 수 있게 하기 위해서다(-324). 하루짜리 일정은 범위 안일 때만 낸다.
 */
public record SchedulePoint(LocalDate date, @Nullable LocalTime time, @Nullable String point) {
    public static List<SchedulePoint> findPoints(String dateStatus, @Nullable LocalDate start,
        @Nullable LocalTime startTime, @Nullable LocalDate end, @Nullable LocalTime endTime,
        LocalDate from, LocalDate to) {
        if (!"FIXED".equals(dateStatus)) {
            return List.of();
        }
        if (start != null && end != null && (!start.equals(end) || !Objects.equals(startTime, endTime))) {
            if (end.isBefore(from) || start.isAfter(to)) {
                return List.of();
            }
            return List.of(new SchedulePoint(start, startTime, "START"), new SchedulePoint(end, endTime, "END"));
        }
        List<SchedulePoint> points = new ArrayList<>();
        addPoint(points, start, startTime, from, to);
        if (start == null) {
            addPoint(points, end, endTime, from, to);
        }
        return points;
    }

    private static void addPoint(List<SchedulePoint> points, @Nullable LocalDate date,
        @Nullable LocalTime time, LocalDate from, LocalDate to) {
        if (date != null && !date.isBefore(from) && !date.isAfter(to)) {
            points.add(new SchedulePoint(date, time, null));
        }
    }
}
