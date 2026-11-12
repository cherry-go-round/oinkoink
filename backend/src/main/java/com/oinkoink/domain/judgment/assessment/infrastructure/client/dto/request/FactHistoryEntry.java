package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request;

import java.time.LocalDate;

import org.jspecify.annotations.Nullable;

/**
 * 판정 요청 {@code person.fact_history}의 한 시점 값(-578). 엔진은 규칙의 기준일과 같거나 앞인 {@code from} 중 가장
 * 늦은 값을 쓰고, 기준일이 첫 {@code from}보다 앞이면 첫 값을 쓴다.
 *
 * @param from 이 값을 적용하기 시작한 날
 * @param state 응답 상태(ANSWERED·NOT_APPLICABLE·UNKNOWN·NOT_ANSWERED)
 * @param value ANSWERED일 때 값. 아니면 null(보내지 않음)
 */
public record FactHistoryEntry(LocalDate from, String state, @Nullable Object value) {
}
