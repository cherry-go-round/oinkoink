package com.oinkoink.domain.member.profile.application.exception;

import org.jspecify.annotations.Nullable;

/**
 * 받을 수 없는 추가 질문 답(명세 A23 400). presentation이 {@link #getCode()}를 오류 코드로, {@link #getField()}를
 * 입력 위치({@code answers[0].value})로 쓴다. 메시지에 답 값을 넣지 않는다(민감한 답, 18번).
 */
public class InvalidQuestionAnswerException extends RuntimeException {

    /** 값 형식, 없는 선택지·칸·대상, 기간 앞뒤, ANSWERED인데 값 없음 */
    public static final String VALIDATION_FAILED = "VALIDATION_FAILED";

    /** 이 질문이 받지 않는 UNKNOWN·NOT_APPLICABLE, NOT_ANSWERED 전송 */
    public static final String ANSWER_STATE_NOT_ALLOWED = "ANSWER_STATE_NOT_ALLOWED";

    private final String code;

    private final @Nullable String field;

    private InvalidQuestionAnswerException(String code, @Nullable String field, String message) {
        super(message);
        this.code = code;
        this.field = field;
    }

    public static InvalidQuestionAnswerException invalid(@Nullable String field, String message) {
        return new InvalidQuestionAnswerException(VALIDATION_FAILED, field, message);
    }

    public static InvalidQuestionAnswerException stateNotAllowed(String field, String message) {
        return new InvalidQuestionAnswerException(ANSWER_STATE_NOT_ALLOWED, field, message);
    }

    public String getCode() {
        return code;
    }

    /** 입력 위치. 요청 전체의 문제면 null */
    public @Nullable String getField() {
        return field;
    }
}
