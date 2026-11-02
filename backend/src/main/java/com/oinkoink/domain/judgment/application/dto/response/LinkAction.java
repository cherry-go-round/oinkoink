package com.oinkoink.domain.judgment.application.dto.response;

import java.util.List;

/**
 * 화면 연결 동작(명세 `linkAction`). type은 INPUT·VIEW_EVIDENCE·NONE이다.
 *
 * @param questionIds 추가 질문 id. 질문 목록(-309)이 생기기 전에는 빈 목록
 */
public record LinkAction(String type, List<String> questionIds) {

    public static LinkAction input() {
        return new LinkAction("INPUT", List.of());
    }

    public static LinkAction viewEvidence() {
        return new LinkAction("VIEW_EVIDENCE", List.of());
    }
}
