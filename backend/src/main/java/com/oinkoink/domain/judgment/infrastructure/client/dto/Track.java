package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;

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
    Documents documents) {
}
