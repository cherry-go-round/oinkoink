package com.oinkoink.domain.judgment.infrastructure.client;

import java.util.Map;
import java.util.Set;

/**
 * 이 공고에서 사용자가 답한 사실값(예: 재학 자녀 수). 같은 키면 프로필 값보다 앞선다(-270 D27).
 *
 * @param facts 값이 있는 사실값
 * @param unknownFields 이 공고에서 "모름"으로 답한 칸
 */
public record NoticeAnswers(Map<String, Object> facts, Set<String> unknownFields) {

    public static NoticeAnswers empty() {
        return new NoticeAnswers(Map.of(), Set.of());
    }

}
