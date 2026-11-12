package com.oinkoink.domain.judgment.additionalquestion.application.exception;



/**
 * 공고 전용 질문인데 지금 기준 판정의 물을 칸·모름 칸에 그 칸이 없어 규칙 ID를 채울 수 없다(A23 -309, 명세
 * {@code QUESTION_NOT_AVAILABLE}). presentation에서 409로 변환한다.
 */
public class QuestionNotAvailableException extends RuntimeException {

    public QuestionNotAvailableException(String questionId) {
        super("이 공고에서 더 묻지 않는 질문입니다: " + questionId);
    }
}
