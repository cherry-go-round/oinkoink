package com.oinkoink.domain.housingapplication.applicationrecord.application;

/** 내 신청 목록(B2)의 탭. 기록의 완료 여부로 나눈다. 계약 완료도 종료 목록으로 옮기기 전에는 진행 중이다. */
public enum ApplicationScope {
    ACTIVE,
    CLOSED
}
