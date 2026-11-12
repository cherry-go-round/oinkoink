package com.oinkoink.domain.judgment.directcheck.application.exception;

/**
 * 판정 기록의 그 신청 구분에 체크할 수 있는 직접 확인 조건이 없다(A31·A32 -665, 404 {@code SUBJECT_NOT_FOUND}).
 * 없는 조건이거나, 있어도 직접 확인 줄(사유 {@code DIRECT_CHECK})이 아니거나, 계약·입주 단계 조건이다.
 */
public class DirectCheckNotFoundException extends RuntimeException {

    public DirectCheckNotFoundException(String assessmentId, String conditionId) {
        super("직접 확인 조건 없음: " + assessmentId + " / " + conditionId);
    }
}
