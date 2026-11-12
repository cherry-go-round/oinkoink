package com.oinkoink.domain.housingapplication.applicationrecord.presentation.status.dto;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.status.dto.request.StatusChangeServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.dto.request.StatusChangeServiceRequest.TargetStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.dto.request.StatusChangeServiceRequest.TerminationReasonInput;

import jakarta.validation.constraints.NotNull;

/**
 * 신청 상태 변경(명세 B4). 07-1 상태 변경 시트와 계약 완료 카드의 「종료 목록으로 옮기기」.
 * 값의 종류({@code TargetStatus}, {@code TerminationReasonInput})는 서비스 입력의 것을 그대로 쓴다.
 *
 * @param status 그 기록 절차의 진행 상태 또는 종료 지시 {@code CLOSED}
 * @param terminationReason {@code status}가 {@code CLOSED}일 때만. 계약 완료 종료는 {@code CONTRACT_COMPLETED}
 */
public record StatusChangeRequest(
    @NotNull TargetStatus status,
    @Nullable TerminationReasonInput terminationReason) {

    public StatusChangeServiceRequest toServiceRequest() {
        return new StatusChangeServiceRequest(status, terminationReason);
    }
}
