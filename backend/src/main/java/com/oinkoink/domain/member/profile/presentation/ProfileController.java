package com.oinkoink.domain.member.profile.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.member.profile.application.OnboardingService;
import com.oinkoink.domain.member.profile.application.ProfileChangePreviewService;
import com.oinkoink.domain.member.profile.application.ProfileQueryService;
import com.oinkoink.domain.member.profile.application.dto.response.ProfileChangePreviewResponse;
import com.oinkoink.domain.member.profile.application.dto.response.ProfileResponse;
import com.oinkoink.domain.member.profile.presentation.api.ProfileApi;
import com.oinkoink.domain.member.profile.presentation.dto.OnboardingStepRequest;
import com.oinkoink.domain.member.profile.presentation.dto.ProfileEditRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 온보딩·내 프로필 API의 실행. HTTP 계약과 문서는 {@link ProfileApi}에서 관리한다.
 */
@RestController
public class ProfileController implements ProfileApi {

    private final OnboardingService onboardingService;

    private final ProfileQueryService profileQueryService;

    private final ProfileChangePreviewService profileChangePreviewService;

    public ProfileController(OnboardingService onboardingService, ProfileQueryService profileQueryService,
        ProfileChangePreviewService profileChangePreviewService) {
        this.onboardingService = onboardingService;
        this.profileQueryService = profileQueryService;
        this.profileChangePreviewService = profileChangePreviewService;
    }

    @Override
    public ApiResponse<ProfileResponse> saveOnboardingStep(Long memberId, int step, OnboardingStepRequest request) {
        return ApiResponse.success(onboardingService.saveOnboardingStep(memberId, step, request.toServiceRequest()));
    }

    @Override
    public ApiResponse<ProfileResponse> completeOnboarding(Long memberId) {
        return ApiResponse.success(onboardingService.completeOnboarding(memberId));
    }

    @Override
    public ApiResponse<ProfileResponse> getMyProfile(Long memberId) {
        return ApiResponse.success(profileQueryService.getProfile(memberId));
    }

    @Override
    public ApiResponse<ProfileResponse> saveProfileStep(Long memberId, int step, ProfileEditRequest request) {
        return ApiResponse.success(onboardingService.saveProfileStep(memberId, step, request.toServiceRequest()));
    }

    @Override
    public ApiResponse<ProfileChangePreviewResponse> previewProfileChange(Long memberId, int step,
        OnboardingStepRequest request) {
        return ApiResponse.success(
            profileChangePreviewService.previewChange(memberId, step, request.toServiceRequest()));
    }
}
