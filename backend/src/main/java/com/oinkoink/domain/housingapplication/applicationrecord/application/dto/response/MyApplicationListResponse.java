package com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ActiveApplicationsResponse.Assessment;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule;

/** 내 신청 목록(B2). 카드 칸은 홈 카드(B1)와 같은 규칙으로 채운다. */
public record MyApplicationListResponse(OffsetDateTime asOf, List<Item> items) {
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    /**
     * @param completed 종료 목록에 속하는지. 계약 완료도 옮기기 전에는 false다
     * @param status 실제 진행 상태. 종료한 기록도 마지막 상태를 그대로 둔다
     * @param terminationReason 미선정·취소·기타 종료 사유. 계약 완료로 종료했거나 진행 중이면 null
     * @param priorityCategory 등록 때 고른 선정순위. 칸별 답이 없는 기록(직접 입력·-310 전 기록)이면 null
     * @param assessment 종료 기록·공고 미연결·신청 구분 미기록이면 null
     * @param nextSchedule 종료 기록·공고 미연결이거나 남은 일정이 없으면 null
     * @param nextTaskGuide 다음 할 일 안내 코드(-837). 같은 기록의 B17 {@code guide}와 같다. 종료 기록은 CLOSED
     * @param house 「주택 바로보기 ›」의 주택(-535). 등록(B10) 때 그 공고의 저장한 주택을 기록해 둔 기록만 있고, 지금 공고에 그
     *     주택이 없으면 null이다. 진행 중·종료 모두 같다
     */
    public record Item(
        String applicationId,
        @Nullable String noticeId,
        @Nullable String agency,
        String noticeTitle,
        boolean corrected,
        @Nullable String statusFlow,
        boolean completed,
        String status,
        @Nullable String terminationReason,
        OffsetDateTime statusRecordedAt,
        @Nullable String applicantType,
        @Nullable String supplyClass,
        @Nullable PriorityCategory priorityCategory,
        @Nullable Assessment assessment,
        @Nullable NextSchedule nextSchedule,
        String nextTaskGuide,
        @Nullable House house) { }

    /**
     * 신청 기록이 가리키는 주택(지금 차수의 모집단위 × 주택형, -535). 주택 상세(A15·A17)를 여는 키이며 주택 이름은 싣지 않는다.
     *
     * @param recruitUnitId 지금 차수의 모집단위 id(A15와 같음). 재추출하면 바뀔 수 있어 FE는 저장하지 않는다
     * @param houseType 주택형 원문(예: 29S)
     */
    public record House(String recruitUnitId, String houseType) { }

    /**
     * @param answerState ANSWERED·UNKNOWN·NOT_PROVIDED
     * @param rank ANSWERED일 때만 있다
     */
    public record PriorityCategory(String answerState, @Nullable Integer rank) { }

    /**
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

        /** 고른 일정을 응답 모양으로 바꾼다. 저장한 주택 목록(F6)도 같은 모양을 쓴다 */
        public static NextSchedule of(NextScheduleRule.NextSchedule schedule) {
            LocalTime time = schedule.time();
            return new NextSchedule(schedule.event(), schedule.point(), schedule.sourceLabel(), schedule.dateStatus(),
                schedule.date(), time == null ? null : time.format(TIME));
        }
    }
}
