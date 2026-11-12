package com.oinkoink.domain.member.profile.application.dto.request;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.AnswerState;

import tools.jackson.databind.JsonNode;

/**
 * 온보딩 한 단계의 답(명세 U1). HTTP 요청에서 형식 검증을 마친 값을 그대로 옮겨 받는다.
 *
 * @param answers 질문별 답. 키는 컬럼 카탈로그 컬럼명이다
 * @param children 4단계 자녀 목록 전체. null이면 자녀 목록을 바꾸지 않는다
 */
public record OnboardingStepServiceRequest(List<AnswerInput> answers, @Nullable List<ChildInput> children) {

    /**
     * 질문 하나의 답.
     *
     * @param key 카탈로그 컬럼명
     * @param state ANSWERED 또는 UNKNOWN
     * @param value ANSWERED일 때 값
     */
    public record AnswerInput(String key, AnswerState state, @Nullable JsonNode value) {
    }

    /**
     * 자녀 한 명.
     *
     * @param birthDate 생년월일 또는 출산 예정일. 오늘 이후면 태아로 저장한다
     * @param residentTogether 주민등록상 같은 세대인지. 태아는 null이다
     */
    public record ChildInput(LocalDate birthDate, @Nullable Boolean residentTogether) {
    }
}
