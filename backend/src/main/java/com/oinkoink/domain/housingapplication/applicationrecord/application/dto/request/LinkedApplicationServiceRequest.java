package com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.AnswerBasis;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.RecordAnswerState;

/**
 * 공고 연결 신청 기록 등록(명세 B10). HTTP 요청에서 형식 검증을 마친 값을 그대로 옮겨 받는다.
 *
 * @param answers 칸을 보내지 않으면 미입력이다
 * @param status 신청 진행 상태. 종료한 기록은 마지막 진행 상태, 모르면 UNKNOWN
 * @param terminationReason 보내면 종료 목록 기록으로 저장한다
 */
public record LinkedApplicationServiceRequest(
    String noticeId,
    @Nullable Answers answers,
    ApplicationStatus status,
    @Nullable TerminationReason terminationReason) {

    public record Answers(
        @Nullable FieldAnswer applicantType,
        @Nullable FieldAnswer supplyClass,
        @Nullable FieldAnswer priorityCategory) {
    }

    /**
     * @param value ANSWERED일 때. 신청자 유형·공급구분은 A1 코드, 선정순위는 B9 {@code optionId}
     * @param basis ANSWERED일 때 값의 출처
     */
    public record FieldAnswer(
        @Nullable RecordAnswerState answerState,
        @Nullable String value,
        @Nullable AnswerBasis basis) {
    }
}
