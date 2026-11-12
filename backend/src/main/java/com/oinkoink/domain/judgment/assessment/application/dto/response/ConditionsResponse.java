package com.oinkoink.domain.judgment.assessment.application.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 선택 신청 구분의 조건별 판정(A3, -251). 명세 {@code docs/api/notice-analysis-api.md} A3 모양이다. 화면 문장은 FE가 만든다.
 *
 * @param conditions 신청 자격 조건(계약·입주 단계 조건 제외)
 * @param postApplyConditions 당첨 뒤 계약·입주 단계에서 지켜야 하는 조건
 */
public record ConditionsResponse(
    String assessmentId,
    Basis basis,
    List<RankGroup> rankGroups,
    List<AssessmentCondition> conditions,
    List<PostApplyCondition> postApplyConditions) {

    /**
     * 판정 적용 기준.
     *
     * @param noticeDate 판정에 쓴 공고 버전의 공고일. 원문에서 못 찾았으면 null
     * @param correctionApplied 판정에 쓴 공고 버전이 정정 버전인지
     * @param baseDates 판정에 실제 쓴 기준일
     * @param todayApplyBasis 오늘 신청 기준(신청일 기준) 판정인지
     * @param profileUpdatedAt 프로필을 마지막으로 고친 시각. 모르면 null
     * @param latestNoticeDate 판정에 쓴 버전이 현재 버전이 아닐 때 현재 버전의 공고일. 그 밖에는 null
     */
    public record Basis(
        @Nullable LocalDate noticeDate,
        boolean correctionApplied,
        List<Comparison.BaseDate> baseDates,
        boolean todayApplyBasis,
        @Nullable OffsetDateTime profileUpdatedAt,
        @Nullable LocalDate latestNoticeDate) {
    }

    /**
     * 순위 묶음 하나의 결과. isBest는 신청 구분의 가장 좋은 묶음이다.
     */
    public record RankGroup(int rank, String result, boolean isBest) {
    }

    /**
     * @param itemCode 대상 항목 코드. -284 이전 기록이면 null
     */
    public record PostApplyCondition(String conditionId, @Nullable String itemCode, String sourceLabel,
        int evidenceCount) {
    }
}
