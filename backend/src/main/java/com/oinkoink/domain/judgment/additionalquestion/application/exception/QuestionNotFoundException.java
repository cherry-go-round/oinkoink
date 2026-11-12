package com.oinkoink.domain.judgment.additionalquestion.application.exception;



/**
 * 없는 질문 ID, 회원의 자녀·세대원이 아닌 대상, 같은 등본 사람이 없는 묶음 질문(A23 -309, 명세 {@code QUESTION_NOT_FOUND}).
 * presentation에서 404로 변환한다.
 */
public class QuestionNotFoundException extends RuntimeException {

    public QuestionNotFoundException(String questionId) {
        super("없는 추가 질문입니다: " + questionId);
    }
}
