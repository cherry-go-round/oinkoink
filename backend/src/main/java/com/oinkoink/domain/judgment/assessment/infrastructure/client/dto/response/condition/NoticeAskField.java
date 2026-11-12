package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition;

import java.util.List;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;

/**
 * 공고 단위로 합친 물을 칸(-270 C2). {@link AskField}의 칸에 같은 칸을 쓰는 경로 목록을 더했다.
 */
public record NoticeAskField(
    int order,
    String purpose,
    String kind,
    String field,
    String memberId,
    List<String> forRuleIds,
    ScopeUnit scopeUnit,
    List<String> applyTrackIds) {
}
