package com.oinkoink.domain.housingapplication.applicationrecord.presentation.dto;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.AnswerBasis;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.RecordAnswerState;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 공고 연결 신청 기록 등록(명세 B10).
 *
 * @param answers 칸을 보내지 않으면 미입력이다
 * @param status 신청 진행 상태. 종료한 기록은 마지막 진행 상태, 모르면 UNKNOWN
 * @param terminationReason 보내면 종료 목록 기록으로 저장한다
 */
public record LinkedApplicationRequest(
    @NotNull @Pattern(regexp = "^[A-Za-z0-9_.-]{1,128}$") String noticeId,
    @Nullable @Valid Answers answers,
    @NotNull ApplicationStatus status,
    @Nullable TerminationReason terminationReason) {

    public LinkedApplicationServiceRequest toServiceRequest() {
        return new LinkedApplicationServiceRequest(noticeId,
            answers == null ? null : answers.toServiceRequest(), status, terminationReason);
    }

    public record Answers(
        @Nullable FieldAnswer applicantType,
        @Nullable FieldAnswer supplyClass,
        @Nullable FieldAnswer priorityCategory) {

        public LinkedApplicationServiceRequest.Answers toServiceRequest() {
            return new LinkedApplicationServiceRequest.Answers(
                applicantType == null ? null : applicantType.toServiceRequest(),
                supplyClass == null ? null : supplyClass.toServiceRequest(),
                priorityCategory == null ? null : priorityCategory.toServiceRequest());
        }
    }

    /**
     * @param value ANSWERED일 때. 신청자 유형·공급구분은 A1 코드, 선정순위는 B9 {@code optionId}
     * @param basis ANSWERED일 때 값의 출처
     */
    public record FieldAnswer(
        @Nullable RecordAnswerState answerState,
        @Nullable String value,
        @Nullable AnswerBasis basis) {

        public LinkedApplicationServiceRequest.FieldAnswer toServiceRequest() {
            return new LinkedApplicationServiceRequest.FieldAnswer(answerState, value, basis);
        }
    }
}
