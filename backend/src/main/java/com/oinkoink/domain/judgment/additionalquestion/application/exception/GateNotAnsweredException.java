package com.oinkoink.domain.judgment.additionalquestion.application.exception;



/**
 * 칼럼 있는 선행에 여는 답이 없는데 뒤 질문을 저장하려 했다(A23 -309, 명세 {@code GATE_NOT_ANSWERED}).
 * presentation에서 409로 변환한다.
 */
public class GateNotAnsweredException extends RuntimeException {

    public GateNotAnsweredException(String questionId) {
        super("선행 질문에 답하지 않았습니다: " + questionId);
    }
}
