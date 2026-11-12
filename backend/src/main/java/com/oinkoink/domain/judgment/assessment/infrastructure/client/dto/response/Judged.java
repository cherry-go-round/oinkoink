package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response;

import java.time.LocalDate;
import java.util.List;

/**
 * 어떤 공고 버전·규칙 차수·엔진·프로필로 판정했는지. 재사용 판단에 쓴다.
 */
public record Judged(
    String noticeVersionId,
    int ruleRevision,
    String schemaVersion,
    String engineVersion,
    LocalDate judgeDate,
    int profileVersion,
    boolean usesApplyDate,
    List<BaseDate> baseDates) {
}
