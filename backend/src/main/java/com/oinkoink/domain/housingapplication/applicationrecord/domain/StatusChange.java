package com.oinkoink.domain.housingapplication.applicationrecord.domain;

import java.util.Set;

import org.jspecify.annotations.Nullable;

/**
 * 신청 기록이 상태 변경(명세 B4)을 받아들인 결과. 저장할 진행 상태·종료 여부·종료 사유와, 이번에 새로 들어간 상태를 담는다.
 *
 * @param previous 바꾸기 전 진행 상태
 * @param status 저장할 진행 상태. 종료해도 마지막 진행 상태를 둔다(ADR 0008)
 * @param terminationReason 종료 사유. 진행 중이거나 계약 완료 종료면 null
 * @param changed 저장한 값과 하나라도 다르면 true. false면 저장하지 않는다
 */
public record StatusChange(
    ApplicationStatus previous,
    ApplicationStatus status,
    boolean completed,
    @Nullable TerminationReason terminationReason,
    boolean changed) {

    private static final Set<ApplicationStatus> SELECTION_STATUSES = Set.of(ApplicationStatus.SELECTED,
        ApplicationStatus.RESERVE, ApplicationStatus.HOUSING_SELECTED);

    /** 이번에 선정·예비·입주대상으로 바뀌었는가. 바뀌었으면 선정 사실을 더한다. */
    public boolean entersSelection() {
        return status != previous && SELECTION_STATUSES.contains(status);
    }

    /** 이번에 계약 완료로 바뀌었는가. 바뀌었으면 계약 사실을 더한다. */
    public boolean entersContract() {
        return status != previous && status == ApplicationStatus.CONTRACTED;
    }
}
