package com.oinkoink.domain.member.profile.domain.history;

import java.time.LocalDate;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;

/**
 * 이력 대상 칸의 한 시점 값(ADR 0020). {@code member_profile_fact_history} 한 행이다.
 *
 * @param from 이 값을 적용하기 시작한 날. 칸의 첫 행은 판정 엔진이 그 이전 기간 전체에 적용한다
 * @param state 응답 상태
 * @param value 판정 요청에 싣는 값. ANSWERED일 때만 있다. DB에서 읽은 값은 JSON 타입(숫자·불·문자·목록)이다
 */
public record FactRecord(LocalDate from, AnswerState state, @Nullable Object value) {

    /** 저장할 답 → 이 날짜부터의 행. ANSWERED가 아니면 값을 두지 않는다(해당 없음의 빈 목록 포함) */
    public static FactRecord of(LocalDate from, ProfileAnswer answer) {
        return new FactRecord(from, answer.state(), answer.isAnswered() ? answer.value() : null);
    }

    public FactRecord startingFrom(LocalDate date) {
        return new FactRecord(date, state, value);
    }
}
