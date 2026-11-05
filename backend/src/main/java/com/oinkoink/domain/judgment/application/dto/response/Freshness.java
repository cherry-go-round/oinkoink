package com.oinkoink.domain.judgment.application.dto.response;

/**
 * 판정 결과의 기준(-355, 명세 A1·A2 `freshness`).
 */
public enum Freshness {

    /** 지금 공고·내 정보 기준 */
    CURRENT,

    /** 분석 중·실패라 이전 기록을 함께 내렸다 */
    PREVIOUS

}
