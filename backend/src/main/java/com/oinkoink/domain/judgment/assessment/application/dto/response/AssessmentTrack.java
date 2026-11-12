package com.oinkoink.domain.judgment.assessment.application.dto.response;

import org.jspecify.annotations.Nullable;

/**
 * 신청 구분 하나의 판정 요약(명세 A1·A2 `tracks[]`).
 *
 * @param rank 순위 요약. 엔진이 순위를 내지 않았으면 null
 * @param allocation 공급 배정 합계. 배정이 없으면 null
 * @param assessmentId A3·A4·A7에 넘기는 값 `{판정 기록 ID}:{trackId}`. 판정 기록이 없으면 null
 */
public record AssessmentTrack(
    String trackId,
    String applicantType,
    String supplyClass,
    String idStatus,
    String result,
    @Nullable TrackRank rank,
    @Nullable TrackAllocation allocation,
    int eligibleUnitCount,
    int totalUnitCount,
    boolean isMyTrack,
    @Nullable String assessmentId,
    TrackResult trackResult) {

    public record TrackRank(String state, @Nullable Integer value) {
    }

    /**
     * @param targetKind 신청 단위
     * @param targetCount 공급 배정 행 수(주택·모집단위 수)
     * @param units 공급 호수 합계
     */
    public record TrackAllocation(String targetKind, int targetCount, int units) {
    }
}
