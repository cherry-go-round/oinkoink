package com.oinkoink.domain.judgment.assessment.application.exception;



/**
 * 없는 판정 id이거나 본인 판정이 아니다(-251, 명세 Reference · 오류 코드 {@code ASSESSMENT_RECORD_NOT_FOUND}).
 * presentation에서 404로 변환한다.
 */
public class AssessmentRecordNotFoundException extends RuntimeException {

    public AssessmentRecordNotFoundException(String assessmentId) {
        super("판정 기록이 없습니다: " + assessmentId);
    }

}
