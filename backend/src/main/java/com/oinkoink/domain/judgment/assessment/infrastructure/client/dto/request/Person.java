package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request;

import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;

/**
 * 판정 요청의 사용자 스냅샷. 값 있음은 facts, 모름은 unknownFields, 해당 없음(앞 답 때문에 묻지 않음)은
 * notApplicableFields의 키, 미입력은 키 없음(-270 D27, -414). 키는 컬럼 카탈로그 식별자다.
 *
 * @param factHistory 값이 바뀐 적 있는 칸의 시점별 값(-578). facts 등은 현재 값이고, 엔진은 이 칸이 있으면 규칙의
 *     기준일로 값을 고른다. 바뀐 칸이 없으면 null이라 보내지 않는다
 */
public record Person(
    int profileVersion,
    Map<String, Object> facts,
    List<String> unknownFields,
    List<String> notApplicableFields,
    List<Member> members,
    History history,
    @Nullable Map<String, List<FactHistoryEntry>> factHistory) {
}
