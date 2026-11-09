package com.oinkoink.domain.preparation.domain;

/** 판정 엔진이 서류 한 줄에 내린 결정. 엔진 계약의 값 그대로다. */
public enum DocumentDecision {
    REQUIRED,
    CHECK_NEEDED,
    NOT_REQUIRED
}
