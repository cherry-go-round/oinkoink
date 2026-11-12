package com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonFormat;

/**
 * 내 신청 일정 달력(-254). {@code asOf}는 서버 기준 시각(KST)이다.
 */
public record PreparationScheduleResponse(OffsetDateTime asOf, LocalDate from, LocalDate to, List<Event> events) {
    /**
     * 달력 일정 하나. 기간은 시작·종료 두 지점으로 나뉘며, 조회 범위와 겹치는 기간은 지점이 범위 밖이어도 낸다.
     * 직접 추가 할 일(CUSTOM)은 -635에서 지웠다.
     *
     * @param event 공고 일정 코드(APPLY·DOC_SUBMIT 등)
     * @param noticeTitle 신청 기록의 공고 제목
     * @param applicationId 일정을 낸 신청 기록 id
     */
    public record Event(String eventId, LocalDate date,
        @Nullable @JsonFormat(pattern = "HH:mm") LocalTime time, String source, @Nullable String event,
        String title, @Nullable String noticeId, @Nullable String noticeTitle, @Nullable String applicationId,
        @Nullable String point, boolean completed) {
    }
}
