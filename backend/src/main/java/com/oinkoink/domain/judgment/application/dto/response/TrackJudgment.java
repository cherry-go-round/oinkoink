package com.oinkoink.domain.judgment.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.infrastructure.client.dto.AskField;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Rank;
import com.oinkoink.domain.judgment.infrastructure.client.dto.ScopeUnit;

/**
 * 신청 경로 하나의 판정 결과(02 경로 칩·내 자격 카드). 판정 API 응답의 경로 칸에서 화면이 쓰는 값만 옮긴다.
 *
 * @param idStatus 경로 식별 상태(MATCH·NO_MATCH·NEED_USER_INFO·NEED_NOTICE_CHECK)
 * @param result 경로 결과(ELIGIBLE·NEEDS_INPUT·NEEDS_REVIEW·INELIGIBLE)
 * @param mainReason 결과 사유 한 줄
 * @param fieldsToAsk 이 경로에서 추가로 물을 칸("추가 확인이 필요해요 (n)")
 * @param view 경로 결과 변형별 화면 값(-280)
 */
public record TrackJudgment(
    String applyTrackId,
    @Nullable String idStatus,
    @Nullable String result,
    @Nullable ScopeUnit bestScopeUnit,
    @Nullable String mainReason,
    @Nullable Rank rank,
    List<AskField> fieldsToAsk,
    TrackView view) {
}
