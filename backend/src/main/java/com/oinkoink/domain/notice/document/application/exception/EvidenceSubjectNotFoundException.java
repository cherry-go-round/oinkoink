package com.oinkoink.domain.notice.document.application.exception;


/**
 * 근거 대상(조건·신청 구분·임대조건 행 등)이 그 판정 기록·공고에 없다(A7·A8 -301, 명세 오류 코드
 * {@code SUBJECT_NOT_FOUND}). presentation에서 404로 변환한다.
 */
public class EvidenceSubjectNotFoundException extends RuntimeException {

    public EvidenceSubjectNotFoundException(String subjectType, String subjectId) {
        super("근거 대상이 없습니다: " + subjectType + " " + subjectId);
    }

}
