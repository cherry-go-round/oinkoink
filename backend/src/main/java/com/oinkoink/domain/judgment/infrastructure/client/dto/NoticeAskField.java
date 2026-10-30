package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;

/**
 * 공고 단위로 합친 물을 칸(-270 C2). {@link AskField}의 칸에 같은 칸을 쓰는 경로 목록을 더했다.
 */
public record NoticeAskField(
    int order,
    String purpose,
    String kind,
    String field,
    String memberId,
    String ruleId,
    String question,
    String answerType,
    List<String> options,
    List<String> forRuleIds,
    ScopeUnit scopeUnit,
    List<String> applyTrackIds) {
}
