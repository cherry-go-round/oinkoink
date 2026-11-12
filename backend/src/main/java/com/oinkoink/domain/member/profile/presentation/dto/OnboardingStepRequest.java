package com.oinkoink.domain.member.profile.presentation.dto;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest;
import com.oinkoink.domain.member.profile.domain.AnswerState;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import tools.jackson.databind.JsonNode;

/**
 * 온보딩 한 단계의 답(명세 U1). 그 단계 화면의 답을 한 번에 보낸다.
 *
 * @param answers 질문별 답(필수). 키는 컬럼 카탈로그 컬럼명이다
 * @param children 4단계 자녀 목록 전체(4단계만, 선택). 보내면 기존 자녀 목록을 바꾼다
 */
public record OnboardingStepRequest(
    @NotNull List<@NotNull @Valid AnswerInput> answers,
    @Nullable List<@NotNull @Valid ChildInput> children) {

    public OnboardingStepServiceRequest toServiceRequest() {
        return new OnboardingStepServiceRequest(
            answers.stream()
                .map(answer -> new OnboardingStepServiceRequest.AnswerInput(
                    answer.key(), answer.state(), answer.value()))
                .toList(),
            children == null ? null : children.stream()
                .map(child -> new OnboardingStepServiceRequest.ChildInput(child.birthDate(), child.residentTogether()))
                .toList());
    }

    /**
     * 질문 하나의 답.
     *
     * @param key 카탈로그 컬럼명(예: {@code applicant_monthly_income})
     * @param state ANSWERED(답함) 또는 UNKNOWN(잘 모르겠어요, 넘어갈게요)
     * @param value ANSWERED일 때 값. 날짜는 {@code "2020-03-12"}, 목록은 코드 배열, 1-4-2 인원은
     *     {@code {"PARENT": 2}} 같은 객체다. 「소득 없음」은 0, 7-1 「해당 없음」·7-2 「없음」은 빈 배열이다
     */
    public record AnswerInput(@NotBlank String key, @NotNull AnswerState state, @Nullable JsonNode value) {
    }

    /**
     * 자녀 추가 시트의 자녀 한 명.
     *
     * @param birthDate 생년월일 또는 출산 예정일(필수). 오늘 이후면 태아로 저장한다
     * @param residentTogether 주민등록상 같은 세대인지. 출생한 자녀는 필수, 태아는 보내지 않는다
     */
    public record ChildInput(@NotNull LocalDate birthDate, @Nullable Boolean residentTogether) {
    }
}
