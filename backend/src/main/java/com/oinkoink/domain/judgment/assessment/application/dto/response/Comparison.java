package com.oinkoink.domain.judgment.assessment.application.dto.response;

import java.time.LocalDate;
import java.util.Map;

import org.jspecify.annotations.Nullable;

/**
 * 화면 문장을 만들 비교 재료(명세 공통 비교 모델 `comparison`). A1 `blockingConditions`, A3 `conditions`가 같이 쓴다.
 *
 * @param field 비교한 사실 칸. 사용자 값이 사실 칸이 아니면 null
 * @param aggregate 세대원 집계(sum·max·min). 단일 값이면 null
 * @param userValue 판정에 쓴 사용자 값. 빠졌거나 모르면 null
 * @param baseDate 기준일. 모르면 null
 */
public record Comparison(
    @Nullable String field,
    @Nullable String aggregate,
    Threshold threshold,
    @Nullable Object userValue,
    @Nullable BaseDate baseDate) {

    /**
     * @param value 기준값. 모르면 null
     * @param unit 단위 코드. 숫자가 아니면 null
     * @param ref 기준표에서 찾은 값이면 그 출처, 아니면 null
     */
    public record Threshold(String op, @Nullable Object value, @Nullable String unit, @Nullable Ref ref) {
    }

    /**
     * @param axes 축 이름(camelCase) → 판정에 쓴 축 값
     */
    public record Ref(String lookupTableId, Map<String, @Nullable Object> axes, String sourceLabel) {
    }

    /**
     * @param kind NOTICE_DATE·FIXED·APPLY_DATE
     */
    public record BaseDate(String kind, LocalDate date) {
    }

    /**
     * 여러 비교를 묶은 규칙의 개별 비교(명세 3.5 `parts[]`). result는 비교 하나의 참·거짓이다.
     */
    public record Part(String field, @Nullable String aggregate, Threshold threshold, @Nullable Object userValue,
        String result) {
    }
}
