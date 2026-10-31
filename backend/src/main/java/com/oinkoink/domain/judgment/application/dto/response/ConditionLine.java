package com.oinkoink.domain.judgment.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.infrastructure.client.dto.Condition;

/**
 * 경로 카드에 한 줄로 보여 줄 조건(-280). 충족 목록·확정된 미충족 1줄에 쓴다.
 *
 * @param subjectLabel 조건의 대상 이름(예: "3순위 신청자")
 * @param sourceLabel 공고 원문 표현
 * @param evidenceClauseIds "원문 보기"로 갈 근거 조항 id
 */
public record ConditionLine(
    String ruleId,
    @Nullable String subjectLabel,
    @Nullable String sourceLabel,
    List<String> evidenceClauseIds) {

    public static ConditionLine from(Condition condition) {
        return new ConditionLine(
            condition.ruleId(),
            condition.display() == null ? null : condition.display().subjectLabel(),
            condition.display() == null ? null : condition.display().sourceLabel(),
            condition.evidenceClauseIds() == null ? List.of() : condition.evidenceClauseIds());
    }

}
