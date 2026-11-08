package com.oinkoink.domain.housingapplication.application;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotNull;

/**
 * 신청 상태 변경(명세 B4). 07-1 상태 변경 시트와 계약 완료 카드의 「종료 목록으로 옮기기」.
 *
 * @param status 그 기록 절차의 진행 상태 또는 종료 지시 {@code CLOSED}
 * @param terminationReason {@code status}가 {@code CLOSED}일 때만. 계약 완료 종료는 {@code CONTRACT_COMPLETED}
 */
public record StatusChangeRequest(
    @NotNull TargetStatus status,
    @Nullable TerminationReasonInput terminationReason) {

    /** 진행 상태 7개와 종료 지시 {@code CLOSED}. 저장 진행 상태는 {@code ApplicationStatus}다. */
    public enum TargetStatus {
        UNKNOWN,
        SUBMITTED,
        DOCUMENT_TARGET,
        SELECTED,
        RESERVE,
        HOUSING_SELECTED,
        CONTRACTED,
        CLOSED
    }

    /** 종료 사유 입력. 계약 완료 종료는 {@code CONTRACT_COMPLETED}이며 저장 사유는 없다(-375/ADR 0008). */
    public enum TerminationReasonInput {
        NOT_SELECTED,
        WITHDRAWN,
        OTHER,
        CONTRACT_COMPLETED
    }
}
