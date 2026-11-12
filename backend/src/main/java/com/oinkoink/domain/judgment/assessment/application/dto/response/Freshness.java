package com.oinkoink.domain.judgment.assessment.application.dto.response;

/**
 * 판정 결과의 기준(-355, 명세 A1·A2 `freshness`).
 */
public enum Freshness {

    /** 지금 공고·내 정보 기준 */
    CURRENT,

    /**
     * 공고 분석·정정 반영 중이거나 공고 분석에 실패해 지금 내 정보로 판정한 이전 기록을 함께 내렸다(-574).
     * 판정 요청 실패에는 쓰지 않는다
     */
    PREVIOUS

}
