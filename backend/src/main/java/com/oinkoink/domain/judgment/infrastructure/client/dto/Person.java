package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;
import java.util.Map;

/**
 * 판정 요청의 사용자 스냅샷. 값 있음은 facts, 모름은 unknownFields, 해당 없음(앞 답 때문에 묻지 않음)은
 * notApplicableFields의 키, 미입력은 키 없음(-270 D27, -414). 키는 컬럼 카탈로그 식별자다.
 */
public record Person(
    int profileVersion,
    Map<String, Object> facts,
    List<String> unknownFields,
    List<String> notApplicableFields,
    List<Member> members,
    History history) {
}
