package com.oinkoink.domain.judgment.assessment.infrastructure.client;

import com.fasterxml.jackson.annotation.JsonInclude;

import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.json.JsonMapper;

/**
 * 판정 API 전용 JSON 변환기. 앱 전체 설정과 분리해 판정 API 계약에만 맞춘다.
 *
 * <ul>
 *     <li>칸 이름은 contract.py와 같은 snake_case</li>
 *     <li>null 칸은 보내지 않는다. Python 모델은 목록 칸에 null을 받지 않고 빠지면 기본값을 쓴다</li>
 *     <li>모르는 칸은 무시한다. 계약에 칸이 늘어도 Java가 먼저 깨지지 않게 한다</li>
 * </ul>
 */
public final class JudgmentJsonMapper {

    private JudgmentJsonMapper() {
    }

    public static JsonMapper create() {
        return JsonMapper.builder()
            .propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE)
            .changeDefaultPropertyInclusion(inclusion -> inclusion.withValueInclusion(JsonInclude.Include.NON_NULL))
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .build();
    }

}
