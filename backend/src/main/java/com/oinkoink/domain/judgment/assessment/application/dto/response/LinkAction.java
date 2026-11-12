package com.oinkoink.domain.judgment.assessment.application.dto.response;

import java.util.List;

/**
 * 화면 연결 동작(명세 `linkAction`). type은 INPUT·VIEW_EVIDENCE·NONE이다.
 *
 * @param questionIds 추가 질문 id(A22 {@code questionId}, -309). 질문이 없는 칸뿐이면 빈 목록이고 화면은 「정보 필요」다
 */
public record LinkAction(String type, List<String> questionIds) {

    public static LinkAction input() {
        return new LinkAction("INPUT", List.of());
    }

    public static LinkAction input(List<String> questionIds) {
        return new LinkAction("INPUT", List.copyOf(questionIds));
    }

    public static LinkAction viewEvidence() {
        return new LinkAction("VIEW_EVIDENCE", List.of());
    }
}
