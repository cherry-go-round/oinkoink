package com.oinkoink.domain.judgment.assessment.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 신청 구분 결과의 세부(명세 A1·A2 `trackResult`).
 *
 * @param autoTransferTrackId 떨어지면 함께 신청되는 신청 구분. 추출이 id를 채우기 전까지 null(-352)
 * @param blockingConditions NO_MATCH일 때 그 결과를 만든 조건
 * @param linkAction 추가 질문 시트 연결. 없으면 null
 */
public record TrackResult(
    String applyUnit,
    @Nullable String autoTransferTrackId,
    List<BlockingCondition> blockingConditions,
    @Nullable LinkAction linkAction) {
}
