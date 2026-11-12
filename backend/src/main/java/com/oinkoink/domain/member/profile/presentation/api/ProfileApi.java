package com.oinkoink.domain.member.profile.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.member.profile.application.dto.response.ProfileChangePreviewResponse;
import com.oinkoink.domain.member.profile.application.dto.response.ProfileResponse;
import com.oinkoink.domain.member.profile.presentation.dto.OnboardingStepRequest;
import com.oinkoink.domain.member.profile.presentation.dto.ProfileEditRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/**
 * 온보딩·내 프로필의 HTTP 계약·문서(명세 U1~U3). Controller는 이 계약의 실행만 구현한다. 모든 경로에 Access 토큰이 필요하다.
 */
@Tag(name = "내 프로필", description = "온보딩 단계 저장·완료와 내 프로필 조회")
public interface ProfileApi {

    @PutMapping("/api/members/me/onboarding/steps/{step}")
    @Operation(summary = "온보딩 단계 저장(U1)",
        description = "온보딩 1~8단계 중 한 단계의 답을 저장하고 저장 후 프로필을 돌려준다. 키는 컬럼 카탈로그 컬럼명이다. "
            + "상태는 ANSWERED(값 필요) 또는 UNKNOWN(잘 모르겠어요, 넘어갈게요)만 보낸다. 앞 질문의 답 때문에 묻지 않는 "
            + "후속 질문은 서버가 NOT_APPLICABLE로 정한다. 4단계는 children에 자녀 목록 전체를 보낸다. "
            + "값이 실제로 바뀌면 회원 입력 버전이 한 번 오른다. 판정은 돌리지 않는다. "
            + "없는 단계는 404 ONBOARDING_STEP_NOT_FOUND, 받을 수 없는 답은 400 PROFILE_ANSWER_INVALID, "
            + "넘어갈 수 없는 질문의 UNKNOWN은 400 PROFILE_ANSWER_NOT_SKIPPABLE입니다.")
    ApiResponse<ProfileResponse> saveOnboardingStep(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "온보딩 단계(1 기본 정보 ~ 8 청약)") @PathVariable int step,
        @Valid @RequestBody OnboardingStepRequest request);

    @PostMapping("/api/members/me/onboarding/complete")
    @Operation(summary = "온보딩 완료(U2)",
        description = "최종 확인 「확인했어요」. 모든 질문을 지나왔으면 온보딩 완료 시각을 기록하고 프로필을 돌려준다. "
            + "이미 완료했으면 그대로 성공한다. 답하지 않은 질문이 남았으면 409 ONBOARDING_INCOMPLETE입니다.")
    ApiResponse<ProfileResponse> completeOnboarding(@Parameter(hidden = true) @AuthenticationPrincipal Long memberId);

    @GetMapping("/api/members/me/profile")
    @Operation(summary = "내 프로필(U3)",
        description = "온보딩 단계별 항목의 값·응답 상태·출처(ONBOARDING/NOTICE), 자녀 목록, 「공고에서 답한 정보」, "
            + "온보딩 완료 여부와 이어서 물을 단계를 돌려준다(11 내 정보, 온보딩 이어하기).")
    ApiResponse<ProfileResponse> getMyProfile(@Parameter(hidden = true) @AuthenticationPrincipal Long memberId);

    @PutMapping("/api/members/me/profile/steps/{step}")
    @Operation(summary = "내 정보 단계 수정(CHG)",
        description = "11 내 정보에서 한 단계(1~8)의 답을 고쳐 저장하고 저장 후 프로필을 돌려준다. answers·children은 "
            + "온보딩 단계 저장(U1)과 같고, additionalAnswers로 그 영역에서 고친 본인 추가 질문 칸(프로필에 저장하는 칸)을 "
            + "함께 보낸다. 추가 질문 칸은 A23과 같이 검사하고 뒤 칸 상태를 다시 계산하며, 고친 칸은 「공고에서 답함」 "
            + "출처에서 빠진다. 금액·날짜는 값이 실제로 바뀔 때만 입력일을 오늘로 바꾼다. 값이 실제로 바뀌면 회원 입력 "
            + "버전이 한 번 오른다. 판정은 돌리지 않는다. 없는 단계는 404 ONBOARDING_STEP_NOT_FOUND, 받을 수 없는 답·"
            + "고칠 수 없는 칸은 400 PROFILE_ANSWER_INVALID, 모름을 받지 않는 질문의 UNKNOWN은 400 "
            + "PROFILE_ANSWER_NOT_SKIPPABLE입니다.")
    ApiResponse<ProfileResponse> saveProfileStep(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "단계(1 기본 정보 ~ 8 청약)") @PathVariable int step,
        @Valid @RequestBody ProfileEditRequest request);

    @PostMapping("/api/members/me/profile/steps/{step}/change-preview")
    @Operation(summary = "저장 전 확인(CHG)",
        description = "저장하지 않고, 이 단계 수정이 미칠 영향만 돌려준다. 결과가 달라질 수 있는 공고 수(진행 중 "
            + "LINKED 신청 공고 수)와 저장하면 바뀌는 항목의 이전·새 값을 담는다. 앞선 답을 바꿔 후속 질문이 함께 바뀌는 "
            + "항목도 포함한다. 안내 문장은 화면이 만든다. 검증은 단계 수정과 같다.")
    ApiResponse<ProfileChangePreviewResponse> previewProfileChange(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "단계(1 기본 정보 ~ 8 청약)") @PathVariable int step,
        @Valid @RequestBody OnboardingStepRequest request);
}
