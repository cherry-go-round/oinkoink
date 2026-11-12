package com.oinkoink.domain.member.profile.application.dto.request;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.AnswerState;

import tools.jackson.databind.JsonNode;

/**
 * 11 내 정보 한 영역의 수정(CHG). HTTP 요청에서 형식 검증을 마친 값을 그대로 옮겨 받는다.
 *
 * @param step 온보딩 칸의 답. 온보딩 단계 저장(U1)과 같다
 * @param additionalAnswers 고친 추가 질문 칸. 없으면 빈 목록
 */
public record ProfileEditServiceRequest(
    OnboardingStepServiceRequest step,
    List<AdditionalAnswerInput> additionalAnswers) {

    /**
     * 추가 질문 칸 하나의 답.
     *
     * @param key 카탈로그 컬럼명
     * @param state ANSWERED·UNKNOWN·NOT_APPLICABLE
     * @param value ANSWERED일 때 값
     */
    public record AdditionalAnswerInput(String key, AnswerState state, @Nullable JsonNode value) {
    }
}
