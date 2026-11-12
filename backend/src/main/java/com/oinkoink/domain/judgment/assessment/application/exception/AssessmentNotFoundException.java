package com.oinkoink.domain.judgment.assessment.application.exception;



/**
 * 판정할 수 있지만 지금 기준 판정 기록이 없다(-355, 명세 Reference · 오류 코드 {@code ASSESSMENT_NOT_FOUND}).
 * 화면은 이 응답을 받으면 A2로 판정한다. presentation에서 404로 변환한다.
 */
public class AssessmentNotFoundException extends RuntimeException {

    public AssessmentNotFoundException(String noticeId) {
        super("지금 기준 판정 기록이 없습니다: " + noticeId);
    }

}
