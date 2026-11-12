package com.oinkoink.domain.member.profile.presentation.dto;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.application.dto.request.ProfileEditServiceRequest;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.presentation.dto.OnboardingStepRequest.AnswerInput;
import com.oinkoink.domain.member.profile.presentation.dto.OnboardingStepRequest.ChildInput;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import tools.jackson.databind.JsonNode;

/**
 * 11 내 정보 한 영역의 수정(CHG). 온보딩 단계 저장(U1)과 같은 온보딩 칸에, 그 영역에서 고친 추가 질문 칸을 더한다.
 * 온보딩 단계 저장은 추가 질문 칸을 받지 않아 요청 타입을 따로 둔다.
 *
 * @param answers 온보딩 질문별 답(필수). 모양·검증은 U1과 같다
 * @param children 4단계 자녀 목록 전체(4단계만, 선택). 보내면 기존 자녀 목록을 바꾼다
 * @param additionalAnswers 고친 추가 질문 칸(선택). 본인 프로필에 저장하는 추가 질문 칸만 받는다
 */
public record ProfileEditRequest(
    @NotNull List<@NotNull @Valid AnswerInput> answers,
    @Nullable List<@NotNull @Valid ChildInput> children,
    @Nullable List<@NotNull @Valid AdditionalAnswerInput> additionalAnswers) {

    public ProfileEditServiceRequest toServiceRequest() {
        List<ProfileEditServiceRequest.AdditionalAnswerInput> additional = additionalAnswers == null
            ? List.of()
            : additionalAnswers.stream()
                .map(input -> new ProfileEditServiceRequest.AdditionalAnswerInput(
                    input.key(), input.state(), input.value()))
                .toList();
        return new ProfileEditServiceRequest(new OnboardingStepRequest(answers, children).toServiceRequest(),
            additional);
    }

    /**
     * 추가 질문 칸 하나의 답.
     *
     * @param key 카탈로그 컬럼명(예: {@code is_artist})
     * @param state ANSWERED, UNKNOWN(모름을 받는 질문만), NOT_APPLICABLE(앞 질문을 아니요로 바꿔 뒤 칸을 비울 때)
     * @param value ANSWERED일 때 값. 모양은 추가 질문 답 저장(A23)과 같다
     */
    public record AdditionalAnswerInput(@NotBlank String key, @NotNull AnswerState state, @Nullable JsonNode value) {
    }
}
