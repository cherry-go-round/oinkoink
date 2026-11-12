package com.oinkoink.domain.housingapplication.applicationrecord.domain.answer;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException;

/**
 * 신청 기록 칸 하나의 답(B10). {@code ANSWERED}만 값과 출처가 있고, 모름·미입력은 값을 채우지 않는다.
 *
 * @param value 신청자 유형·공급구분은 A1 코드, 선정순위는 B9 {@code optionId}
 */
public record RecordAnswer(RecordAnswerState answerState, @Nullable String value, @Nullable AnswerBasis basis) {

    public static final RecordAnswer NOT_PROVIDED = new RecordAnswer(RecordAnswerState.NOT_PROVIDED, null, null);

    /**
     * @param answerState 없으면 칸을 보내지 않은 것으로 보고 미입력이다
     * @throws InvalidApplicationRecordException 입력 상태와 값·출처가 맞지 않음
     */
    public static RecordAnswer of(@Nullable RecordAnswerState answerState, @Nullable String value,
        @Nullable AnswerBasis basis) {
        if (answerState == null || answerState == RecordAnswerState.NOT_PROVIDED) {
            requireEmpty(value, basis);
            return NOT_PROVIDED;
        }
        if (answerState == RecordAnswerState.UNKNOWN) {
            requireEmpty(value, basis);
            return new RecordAnswer(RecordAnswerState.UNKNOWN, null, null);
        }
        if (value == null || value.isBlank() || basis == null) {
            throw new InvalidApplicationRecordException("ANSWERED 칸은 값과 출처가 필요합니다.");
        }
        return new RecordAnswer(RecordAnswerState.ANSWERED, value, basis);
    }

    public boolean answered() {
        return answerState == RecordAnswerState.ANSWERED;
    }

    private static void requireEmpty(@Nullable String value, @Nullable AnswerBasis basis) {
        if (value != null || basis != null) {
            throw new InvalidApplicationRecordException("값을 고르지 않은 칸에 값이나 출처가 있습니다.");
        }
    }
}
