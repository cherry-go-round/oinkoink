package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;
import java.util.Map;

/**
 * 판정 요청의 사용자 스냅샷. 값 있음은 facts, 모름은 unknownFields의 키, 미입력은 키 없음(-270 D27).
 */
public record Person(
    int profileVersion,
    Map<String, Object> facts,
    List<String> unknownFields,
    List<Member> members,
    History history) {
}
