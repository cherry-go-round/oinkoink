package com.oinkoink.domain.judgment.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.application.dto.response.AssessmentCondition.MissingField;

/**
 * 선택 신청 구분의 예상 순위·가점(A4, -356). 명세 {@code docs/api/notice-analysis-api.md} 6장 모양이다.
 *
 * @param points 가점. 가점제가 없거나 엔진이 아직 가점을 내지 않으면 null(가점 옮기기는 -275 할 일 7)
 */
public record RankingResponse(String assessmentId, Rank rank, @Nullable Points points) {

    /**
     * @param state RANKED·UNDETERMINED·NONE·LOTTERY·NO_RANK_STEP
     * @param value RANKED일 때 예상 순위. 그 밖에는 null
     * @param basisConditions 지금 순위를 정한 조건
     * @param pendingHigherRanks 정보가 부족해 아직 확인하지 못한 더 높은 순위
     */
    public record Rank(
        String state,
        @Nullable Integer value,
        List<BasisCondition> basisConditions,
        List<PendingHigherRank> pendingHigherRanks,
        int evidenceCount) {
    }

    /**
     * @param itemCode 대상 항목 코드(-284 {@code topic_code}). -284 이전 기록이면 null
     */
    public record BasisCondition(String conditionId, @Nullable String itemCode, String sourceLabel) {
    }

    /**
     * @param missingFields 그 순위를 확인하려면 입력해야 하는 칸
     */
    public record PendingHigherRank(int rank, List<MissingField> missingFields) {
    }

    /**
     * 명세 6장 {@code points}. 엔진 가점 계산(-275) 전에는 만들지 않는다.
     *
     * @param maxTotal 공고에 총점이 있을 때만
     */
    public record Points(int knownTotal, @Nullable Integer maxTotal, int undeterminedCount, List<PointsItem> items) {
    }

    /**
     * @param points SCORED일 때 점수. 그 밖에는 null
     * @param reasonCode UNDETERMINED의 대표 사유. 그 밖에는 null
     */
    public record PointsItem(
        String itemId,
        String itemCode,
        String title,
        String state,
        @Nullable Integer points,
        int maxPoints,
        @Nullable String reasonCode,
        List<MissingField> missingFields,
        List<String> proofDocumentNames,
        LinkAction linkAction,
        int evidenceCount) {
    }
}
