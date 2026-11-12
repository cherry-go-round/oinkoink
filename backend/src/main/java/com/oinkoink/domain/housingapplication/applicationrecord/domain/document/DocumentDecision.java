package com.oinkoink.domain.housingapplication.applicationrecord.domain.document;

/** 서류가 그 신청 구분의 신청자 모두가 내는 것인지, 조건에 해당할 때만 내는 것인지(-638). 추출의 서류 묶음으로 정한다. */
public enum DocumentDecision {
    REQUIRED,
    CONDITIONAL
}
