package com.oinkoink.domain.judgment.additionalquestion.application.dto.response;

import java.util.List;

import com.oinkoink.domain.judgment.assessment.application.dto.response.Freshness;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;

/**
 * 추가 질문 목록(명세 A22).
 *
 * @param assessmentState A1과 같은 값. 판정 전·판정 미지원이면 질문이 없다
 * @param freshness A1과 같은 값
 * @param totalCount 남은 질문 수(공고 전체 기준, 모름으로 답한 질문은 세지 않는다)
 * @param questions 엔진 순서. {@code questionIds}를 주면 그 질문만
 */
public record AdditionalQuestionsResponse(
    JudgmentStatus assessmentState,
    Freshness freshness,
    int totalCount,
    List<AdditionalQuestion> questions) {

    public static AdditionalQuestionsResponse empty(JudgmentStatus state) {
        return new AdditionalQuestionsResponse(state, Freshness.CURRENT, 0, List.of());
    }
}
