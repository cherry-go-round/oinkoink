package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track;

import java.util.List;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.AskField;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.CheckGuide;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.document.Documents;

/**
 * 신청 경로 하나의 판정 결과.
 */
public record Track(
    String applyTrackId,
    Identification identification,
    String result,
    ScopeUnit bestScopeUnit,
    String mainReason,
    List<String> decisiveRuleIds,
    List<ScopeUnitResult> scopeUnits,
    List<UnitResult> units,
    List<Condition> conditions,
    List<AskField> fieldsToAsk,
    Rank rank,
    Points points,
    Documents documents,
    // 직접 확인할 사항(-392). 칸이 없던 기록은 null
    List<CheckGuide> checkGuides) {
}
