package com.oinkoink.domain.housingapplication.applicationrecord.domain;

/** 종료 목록 기록의 종료 사유(ADR 0008). 계약 완료로 종료한 기록은 사유가 없다. */
public enum TerminationReason {
    NOT_SELECTED,
    WITHDRAWN,
    OTHER
}
