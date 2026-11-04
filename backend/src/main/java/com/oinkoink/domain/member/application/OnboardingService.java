package com.oinkoink.domain.member.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.application.dto.request.OnboardingStepRequest;
import com.oinkoink.domain.member.application.dto.request.OnboardingStepRequest.ChildInput;
import com.oinkoink.domain.member.application.dto.response.ProfileResponse;
import com.oinkoink.domain.member.domain.profile.ChildProfile;
import com.oinkoink.domain.member.domain.profile.OnboardingProfile;
import com.oinkoink.domain.member.domain.profile.ProfileAnswer;
import com.oinkoink.domain.member.domain.profile.ProfileCatalog;
import com.oinkoink.domain.member.domain.profile.ProfileSection;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository.StoredChild;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository.StoredSection;

/**
 * 온보딩 단계 저장·완료(명세 U1·U2). 저장 순서: 검사·후속 상태 다시 계산(도메인) → 바뀐 표만 저장 →
 * 실제로 바뀌었으면 입력 버전 +1 한 번. 저장할 때 판정은 돌리지 않는다.
 */
@Service
public class OnboardingService {

    private final ProfileCatalog catalog;

    private final MemberProfileRepository profileRepository;

    private final MemberInputVersionService inputVersionService;

    private final ProfileQueryService profileQueryService;

    private final Clock clock;

    public OnboardingService(ProfileCatalog catalog, MemberProfileRepository profileRepository,
        MemberInputVersionService inputVersionService, ProfileQueryService profileQueryService, Clock clock) {
        this.catalog = catalog;
        this.profileRepository = profileRepository;
        this.inputVersionService = inputVersionService;
        this.profileQueryService = profileQueryService;
        this.clock = clock;
    }

    /**
     * 한 단계의 답을 저장하고 저장 후 프로필을 돌려준다. 같은 답을 다시 보내면 아무것도 바꾸지 않는다.
     *
     * @param step 1~8
     */
    @Transactional
    public ProfileResponse saveOnboardingStep(long memberId, int step, OnboardingStepRequest request) {
        LocalDate today = LocalDate.now(clock.withZone(ProfileQueryService.KST));
        OnboardingProfile before = findOnboardingProfile(memberId);
        Map<String, ProfileAnswer> input = ProfileAnswerInputs.toAnswers(catalog, request.answers());
        OnboardingProfile after = before.applyStep(step, input, toChildren(request.children(), today), today);

        boolean changed = false;
        if (!after.hasSameAnswers(before)) {
            profileRepository.saveSection(memberId, ProfileSection.BASIC, after.getAnswers());
            changed = true;
        }
        if (!after.hasSameChildren(before)) {
            profileRepository.replaceChildren(memberId, after.getChildren());
            changed = true;
        }
        if (changed) {
            inputVersionService.increaseInputVersion(memberId);
        }
        return profileQueryService.getProfile(memberId);
    }

    /**
     * 최종 확인 「확인했어요」. 모든 질문을 지나왔으면 완료 시각을 기록한다. 이미 완료했으면 그대로 성공한다.
     * 값이 바뀌지 않으므로 입력 버전은 올리지 않는다.
     *
     * @throws OnboardingIncompleteException 답하지 않은 질문이 남았을 때
     */
    @Transactional
    public ProfileResponse completeOnboarding(long memberId) {
        Integer resumeStep = findOnboardingProfile(memberId).findResumeStep();
        if (resumeStep != null) {
            throw new OnboardingIncompleteException(resumeStep);
        }
        profileRepository.saveOnboardingCompleted(memberId);
        return profileQueryService.getProfile(memberId);
    }

    private OnboardingProfile findOnboardingProfile(long memberId) {
        Map<String, ProfileAnswer> stored = profileRepository.findSection(memberId, ProfileSection.BASIC)
            .map(StoredSection::answers)
            .orElse(Map.of());
        List<ChildProfile> children = profileRepository.findChildren(memberId).stream()
            .map(StoredChild::child)
            .toList();
        return OnboardingProfile.of(catalog, stored, children);
    }

    private static @Nullable List<ChildProfile> toChildren(@Nullable List<ChildInput> inputs, LocalDate today) {
        if (inputs == null) {
            return null;
        }
        return inputs.stream()
            .map(input -> ChildProfile.of(input.birthDate(), input.residentTogether(), today))
            .toList();
    }
}
