package com.oinkoink.domain.member.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.member.application.OnboardingService;
import com.oinkoink.domain.member.application.ProfileQueryService;
import com.oinkoink.domain.member.application.dto.request.OnboardingStepRequest;
import com.oinkoink.domain.member.application.dto.response.ProfileResponse;
import com.oinkoink.global.response.ApiResponse;

/**
 * 온보딩·내 프로필 API의 실행. HTTP 계약과 문서는 {@link ProfileApi}에서 관리한다.
 */
@RestController
public class ProfileController implements ProfileApi {

    private final OnboardingService onboardingService;

    private final ProfileQueryService profileQueryService;

    public ProfileController(OnboardingService onboardingService, ProfileQueryService profileQueryService) {
        this.onboardingService = onboardingService;
        this.profileQueryService = profileQueryService;
    }

    @Override
    public ApiResponse<ProfileResponse> saveOnboardingStep(Long memberId, int step, OnboardingStepRequest request) {
        return ApiResponse.success(onboardingService.saveOnboardingStep(memberId, step, request));
    }

    @Override
    public ApiResponse<ProfileResponse> completeOnboarding(Long memberId) {
        return ApiResponse.success(onboardingService.completeOnboarding(memberId));
    }

    @Override
    public ApiResponse<ProfileResponse> getMyProfile(Long memberId) {
        return ApiResponse.success(profileQueryService.getProfile(memberId));
    }
}
