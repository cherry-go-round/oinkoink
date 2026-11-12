package com.oinkoink.domain.housingapplication.applicationrecord.application;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.AnswerBasis;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.RecordAnswerState;

/**
 * 신청 기록에 저장한 칸별 답(B10 응답·B3 {@code answers}). DB {@code answers_json}과 같은 모양이며 등록 당시 값 그대로다.
 */
public record ApplicationAnswers(Answer applicantType, Answer supplyClass, Answer priorityCategory) {

    /**
     * 빈 칸은 JSON에서 뺀다. 모름·미입력은 {@code answerState}만 있다.
     *
     * @param value 신청자 유형·공급구분 코드. 선정순위는 값 대신 아래 세 칸
     * @param rank 선정순위의 순위
     * @param conditionId 선정순위의 규칙 id
     * @param optionId 선정순위의 B9 선택지 id. 수정 화면(B12)이 고른 값을 채운다
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Answer(
        RecordAnswerState answerState,
        @Nullable String value,
        @Nullable Integer rank,
        @Nullable String conditionId,
        @Nullable String optionId,
        @Nullable AnswerBasis basis) {
    }
}
