package com.oinkoink.domain.judgment.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 02 경로 결과 변형 하나에 필요한 화면 값(-280). 경로 결과에 따라 해당 칸만 채우고 나머지는 null이다.
 *
 * <ul>
 *     <li>ELIGIBLE: {@code rankCardOpen = true}, {@code otherRankHint}(있을 때)</li>
 *     <li>NEEDS_INPUT: {@code metConditions}, {@code askCount}</li>
 *     <li>NEEDS_REVIEW: {@code reviewReason}</li>
 *     <li>INELIGIBLE: {@code unmetCondition}</li>
 * </ul>
 *
 * @param headline 화면 한 줄. {@code summary}와 다른 순위 안내를 " · "로 이은 값
 *     (예: "지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인")
 * @param summary 경로 결과 한 줄(예: "지원 가능 (3순위)", "추가 확인이 필요해요 (2)", 사유 문구, 미충족 문구)
 * @param rankCardOpen 순위·가점 카드를 펼칠지. ELIGIBLE일 때만 true
 * @param metConditions 종합에 반영한 충족 조건 목록
 * @param askCount 이 경로에서 더 물을 칸 수("추가 확인이 필요해요 (n)"의 n)
 * @param reviewReason 확인 필요 사유 한 줄
 * @param unmetCondition 경로 결과를 낸 확정된 미충족 조건 하나
 * @param otherRankHint 더 높은 순위가 정보 입력 필요일 때 안내 한 줄
 */
public record TrackView(
    @Nullable String headline,
    @Nullable String summary,
    boolean rankCardOpen,
    @Nullable List<ConditionLine> metConditions,
    @Nullable Integer askCount,
    @Nullable String reviewReason,
    @Nullable ConditionLine unmetCondition,
    @Nullable String otherRankHint) {
}
