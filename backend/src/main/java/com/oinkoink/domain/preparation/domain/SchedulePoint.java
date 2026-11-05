package com.oinkoink.domain.preparation.domain;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

import org.jspecify.annotations.Nullable;

/** 원문 기간을 시작·종료 지점으로 바꾸며 없는 날짜와 시각을 생성하지 않는다. */
public record SchedulePoint(LocalDate date, @Nullable LocalTime time, @Nullable String point) {
    public static List<SchedulePoint> findPoints(String dateStatus, @Nullable LocalDate start,
        @Nullable LocalTime startTime, @Nullable LocalDate end, @Nullable LocalTime endTime,
        LocalDate from, LocalDate to) {
        if (!"FIXED".equals(dateStatus)) {
            return List.of();
        }
        boolean period = start != null && end != null
            && (!start.equals(end) || !Objects.equals(startTime, endTime));
        List<SchedulePoint> points = new ArrayList<>();
        addPoint(points, start, startTime, period ? "START" : null, from, to);
        if (period || start == null) {
            addPoint(points, end, endTime, period ? "END" : null, from, to);
        }
        return points;
    }

    private static void addPoint(List<SchedulePoint> points, @Nullable LocalDate date,
        @Nullable LocalTime time, @Nullable String point, LocalDate from, LocalDate to) {
        if (date != null && !date.isBefore(from) && !date.isAfter(to)) {
            points.add(new SchedulePoint(date, time, point));
        }
    }
}
