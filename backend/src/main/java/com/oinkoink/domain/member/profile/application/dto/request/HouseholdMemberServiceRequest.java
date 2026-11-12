package com.oinkoink.domain.member.profile.application.dto.request;

import java.time.LocalDate;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.AnswerState;

/**
 * 세대원 카드 한 장(명세 A24 추가·A25 수정). HTTP 요청에서 형식 검증을 마친 값을 그대로 옮겨 받는다.
 *
 * @param relation 본인 기준 관계 코드
 * @param birthDate 생년월일. null이면 아직 묻지 않은 상태로 저장한다
 * @param isResidentTogether 주민등록상 같은 등본인지. null이면 아직 묻지 않은 상태로 저장한다
 */
public record HouseholdMemberServiceRequest(
    String relation,
    @Nullable DateAnswer birthDate,
    @Nullable BooleanAnswer isResidentTogether) {

    /**
     * @param answerState ANSWERED 또는 UNKNOWN
     * @param value ANSWERED일 때 값
     */
    public record DateAnswer(AnswerState answerState, @Nullable LocalDate value) {
    }

    /**
     * @param answerState ANSWERED 또는 UNKNOWN
     * @param value ANSWERED일 때 값
     */
    public record BooleanAnswer(AnswerState answerState, @Nullable Boolean value) {
    }
}
