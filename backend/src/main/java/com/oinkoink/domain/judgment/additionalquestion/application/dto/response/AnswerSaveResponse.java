package com.oinkoink.domain.judgment.additionalquestion.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 답 저장 결과(명세 A23).
 *
 * @param savedQuestionId 저장한 질문
 * @param followUpQuestion 방금 답으로 열린 뒤 질문(여럿이면 아직 답 없는 첫 질문). 없으면 null
 * @param remainingQuestionIds 저장 뒤 다시 판정한 남은 질문 ID, 엔진 순서(-309 D1). 저장한 질문은 뺀다.
 *     판정하지 못했으면(분석 중·실패) null이고, 화면은 처음 받은 목록을 이어 묻는다
 */
public record AnswerSaveResponse(
    String savedQuestionId,
    @Nullable AdditionalQuestion followUpQuestion,
    @Nullable List<String> remainingQuestionIds) {
}
