package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track;

import java.util.List;

/**
 * 배점 항목 하나(-270 C3, -275). 구간별 규칙 여러 개를 한 항목으로 묶는다.
 *
 * @param itemCode 배점 항목 코드(규칙 points_item)
 * @param label 배점표 원문 항목 이름
 * @param points 얻은 점수(감점은 음수). NOT_MET은 0, UNDETERMINED는 null
 * @param maxPoints 묶인 규칙 점수 중 최댓값. 감점 항목은 0
 * @param state SCORED·NOT_MET·UNDETERMINED
 * @param mainReason UNDETERMINED의 대표 사유
 */
public record PointItem(
    String itemCode,
    String label,
    Integer points,
    int maxPoints,
    String state,
    List<String> ruleIds,
    List<String> missingFields,
    List<String> reasons,
    String mainReason,
    List<String> evidenceClauseIds,
    List<String> proofDocRequirementIds) {
}
