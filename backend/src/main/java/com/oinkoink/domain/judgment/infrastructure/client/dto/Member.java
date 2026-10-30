package com.oinkoink.domain.judgment.infrastructure.client.dto;

import java.util.List;
import java.util.Map;

/**
 * 세대원 한 사람의 사실값. 부모·세대 합계 값은 보내지 않는다(-270 D27).
 */
public record Member(
    String memberId,
    String relation,
    Map<String, Object> facts,
    List<String> unknownFields) {
}
