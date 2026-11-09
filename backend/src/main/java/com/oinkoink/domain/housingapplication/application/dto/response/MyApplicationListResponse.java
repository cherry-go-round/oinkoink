package com.oinkoink.domain.housingapplication.application.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.application.dto.response.ActiveApplicationsResponse.Assessment;

/** 내 신청 목록(B2). 카드 칸은 홈 카드(B1)와 같은 규칙으로 채운다. */
public record MyApplicationListResponse(OffsetDateTime asOf, List<Item> items) {

    /**
     * @param completed 종료 목록에 속하는지. 계약 완료도 옮기기 전에는 false다
     * @param status 실제 진행 상태. 종료한 기록도 마지막 상태를 그대로 둔다
     * @param terminationReason 미선정·취소·기타 종료 사유. 계약 완료로 종료했거나 진행 중이면 null
     * @param priorityCategory 등록 때 고른 선정순위. 칸별 답이 없는 기록(직접 입력·-310 전 기록)이면 null
     * @param assessment 종료 기록·공고 미연결·신청 구분 미기록이면 null
     * @param nextSchedule 종료 기록·공고 미연결이거나 남은 일정이 없으면 null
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
        @Nullable NextSchedule nextSchedule) { }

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
        @Nullable String time) { }
}
