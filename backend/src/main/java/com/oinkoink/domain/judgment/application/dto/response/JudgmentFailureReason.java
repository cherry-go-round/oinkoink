package com.oinkoink.domain.judgment.application.dto.response;

import com.oinkoink.domain.judgment.infrastructure.client.RequestFailureReason;

/**
 * {@link JudgmentStatus#FAILED}의 까닭. 판정 API의 ERROR와 요청 실패 까닭({@link RequestFailureReason})을 함께 담는다.
 */
public enum JudgmentFailureReason {

    /** 판정 API가 이 공고 계산에 실패했다(ERROR) */
    JUDGMENT_ERROR,

    CONNECTION,

    OVERLOADED,

    TIMEOUT,

    BAD_RESPONSE;

    public static JudgmentFailureReason from(RequestFailureReason reason) {
        return switch (reason) {
            case CONNECTION -> CONNECTION;
            case OVERLOADED -> OVERLOADED;
            case TIMEOUT -> TIMEOUT;
            case BAD_RESPONSE -> BAD_RESPONSE;
        };
    }

}
