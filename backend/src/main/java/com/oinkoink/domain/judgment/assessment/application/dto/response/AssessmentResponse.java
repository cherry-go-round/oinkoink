package com.oinkoink.domain.judgment.assessment.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 공고 판정 조회·실행(A1·A2, -355)의 결과. 명세 `docs/api/notice-analysis-api.md` A1·A2 모양이다. 화면 문장은 FE가 만든다.
 *
 * @param assessmentState 판정 처리 상태(명세 Reference · 상태 코드)
 * @param freshness 결과가 지금 기준이면 CURRENT, UPDATING·공고 분석 실패에 이전 기록을 함께 내리면 PREVIOUS
 * @param retryAfterSeconds UPDATING일 때만 다시 부를 간격(초)
 * @param failureReason FAILED일 때만 실패 까닭
 * @param defaultTrack 처음 보여 줄 신청 구분. 판정 결과가 없으면 null
 * @param tracks 신청 구분별 결과. 판정 결과가 없으면 빈 목록
 */
public record AssessmentResponse(
    JudgmentStatus assessmentState,
    Freshness freshness,
    @Nullable Integer retryAfterSeconds,
    @Nullable AssessmentFailureReason failureReason,
    @Nullable DefaultTrack defaultTrack,
    List<AssessmentTrack> tracks) {

    public static AssessmentResponse withoutResult(JudgmentStatus state) {
        return new AssessmentResponse(state, Freshness.CURRENT, null, null, null, List.of());
    }
}
