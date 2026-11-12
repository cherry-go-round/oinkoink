package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * 상세 판정 요청({@code POST /internal/judgments}). 공고별 칸은 {@link NoticeContext}와 같고 맨 위에 둔다.
 */
public record JudgmentDetailRequest(
    String requestId,
    LocalDate judgeDate,
    String noticeVersionId,
    String myApplyTrackId,
    String applicationStatus,
    List<String> submittedDocStages,
    List<String> pointsSelected,
    Map<String, String> selected,
    NoticeAnswers noticeAnswers,
    Person person,
    Boolean wantTrace) {
}
