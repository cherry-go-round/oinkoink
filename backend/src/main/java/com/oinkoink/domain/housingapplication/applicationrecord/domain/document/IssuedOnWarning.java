package com.oinkoink.domain.housingapplication.applicationrecord.domain.document;

/** 발급일이 발급 기준을 벗어났다는 경고. 저장을 막지 않고, 문장은 FE가 만든다. */
public enum IssuedOnWarning {
    ISSUED_BEFORE_NOTICE_DATE,
    ISSUE_WINDOW_EXCEEDED
}
