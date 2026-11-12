package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request;

import java.util.List;
import java.util.Map;

/**
 * 공고별 요청 칸. 묶음 요청의 items[] 한 칸이다. 신청 순위는 selected의 키 "rank"로 보낸다(-270 C4).
 * 공고 전용 칸 답은 noticeAnswers다(-392 D3, 자가 확인 답 self_check_answers를 대신함).
 */
public record NoticeContext(
    String noticeVersionId,
    String myApplyTrackId,
    String applicationStatus,
    List<String> submittedDocStages,
    List<String> pointsSelected,
    Map<String, String> selected,
    NoticeAnswers noticeAnswers) {
}
