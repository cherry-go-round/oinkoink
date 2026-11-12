package com.oinkoink.domain.notice.document.application.exception;


/**
 * 근거 대상이 잘못됐다: 모르는 {@code subjectType}이거나 필요한 {@code subjectId}가 없다(A7·A8 -301, 명세 오류 코드
 * {@code INVALID_SUBJECT}). presentation에서 400으로 변환한다.
 */
public class InvalidEvidenceSubjectException extends RuntimeException {

    public InvalidEvidenceSubjectException(String subjectType) {
        super("잘못된 근거 대상입니다: " + subjectType);
    }

}
