package com.oinkoink.domain.housingapplication.applicationrecord.domain.document;

/** 서류 준비 상태. 준비 체크는 실제 제출을 뜻하지 않는다. */
public enum DocumentCheckState {
    UNPREPARED,
    PREPARED,
    REPLACED_BY_MYMY
}
