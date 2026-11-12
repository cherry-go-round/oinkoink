package com.oinkoink.domain.housingapplication.applicationrecord.domain;

/** 회원이 기록한 신청 진행 상태. 기록의 완료 여부와 구별한다. */
public enum ApplicationStatus {
    UNKNOWN,
    SUBMITTED,
    DOCUMENT_TARGET,
    SELECTED,
    RESERVE,
    HOUSING_SELECTED,
    CONTRACTED
}
