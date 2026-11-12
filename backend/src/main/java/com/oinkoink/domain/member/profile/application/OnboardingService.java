package com.oinkoink.domain.member.profile.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest;
import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest.ChildInput;
import com.oinkoink.domain.member.profile.application.dto.request.ProfileEditServiceRequest;
import com.oinkoink.domain.member.profile.application.dto.response.ProfileResponse;
import com.oinkoink.domain.member.profile.application.exception.OnboardingIncompleteException;
import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.Profile;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.infrastructure.OnboardingCompletionDao;
import com.oinkoink.domain.member.profile.infrastructure.ProfileRepository;

/**
 * 온보딩 단계 저장·완료(명세 U1·U2)와 내 정보 영역 수정(CHG). 프로필을 읽고 → {@link Profile}이 검사·계산하고 →
 * {@link ProfileSaveService}가 바뀐 것만 저장한다. 시점별 값 기록과 입력 버전 +1은 저장이 맡는다(ADR 0028).
 * 저장할 때 판정은 돌리지 않는다.
 */
@Service
public class OnboardingService {

    private final ProfileCatalog catalog;

    private final ProfileRepository profileRepository;

    private final ProfileSaveService profileSaveService;

    private final OnboardingCompletionDao completionDao;

    private final ProfileQueryService profileQueryService;

    private final QuestionCatalog questionCatalog;

    private final QuestionAnswerConverter questionAnswerConverter;

    private final Clock clock;

    public OnboardingService(
        ProfileCatalog catalog,
        ProfileRepository profileRepository,
        ProfileSaveService profileSaveService,
        OnboardingCompletionDao completionDao,
        ProfileQueryService profileQueryService,
        QuestionCatalog questionCatalog,
        QuestionAnswerConverter questionAnswerConverter,
        Clock clock) {
        this.catalog = catalog;
        this.profileRepository = profileRepository;
        this.profileSaveService = profileSaveService;
        this.completionDao = completionDao;
        this.profileQueryService = profileQueryService;
        this.questionCatalog = questionCatalog;
        this.questionAnswerConverter = questionAnswerConverter;
        this.clock = clock;
    }

    /**
     * 한 단계의 답을 저장하고 저장 후 프로필을 돌려준다. 같은 답을 다시 보내면 아무것도 바꾸지 않는다.
     *
     * @param step 1~8
     */
    @Transactional
    public ProfileResponse saveOnboardingStep(long memberId, int step, OnboardingStepServiceRequest request) {
        LocalDate today = LocalDate.now(clock);
        Profile before = profileRepository.findByMemberId(memberId);
        Profile after = applyStep(before, step, request, today);
        profileSaveService.save(memberId, before, after, today);
        return profileQueryService.getProfile(memberId);
    }

    /**
     * 내 정보 한 영역을 고쳐 저장하고 저장 후 프로필을 돌려준다. 온보딩 칸은 온보딩 단계 저장과 같게 반영하고, 고친 추가 질문
     * 칸을 이어서 반영한 뒤 한 번에 저장한다. 같은 답을 다시 보내면 아무것도 바꾸지 않는다.
     *
     * @param step 1~8
     */
    @Transactional
    public ProfileResponse saveProfileStep(long memberId, int step, ProfileEditServiceRequest request) {
        LocalDate today = LocalDate.now(clock);
        // 추가 질문 칸을 먼저 검사해 잘못된 요청이면 아무것도 저장하지 않는다
        Map<String, ProfileAnswer> additionalAnswers = ProfileAdditionalAnswerInputs.toAnswers(catalog,
            questionCatalog, questionAnswerConverter, request.additionalAnswers(), today);
        Profile before = profileRepository.findByMemberId(memberId);
        Profile after = applyStep(before, step, request.step(), today).applySelfAnswers(additionalAnswers, today);
        profileSaveService.save(memberId, before, after, today);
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
        Integer resumeStep = profileRepository.findByMemberId(memberId).findResumeStep();
        if (resumeStep != null) {
            throw new OnboardingIncompleteException(resumeStep);
        }
        completionDao.saveOnboardingCompleted(memberId);
        return profileQueryService.getProfile(memberId);
    }

    private Profile applyStep(Profile profile, int step, OnboardingStepServiceRequest request, LocalDate today) {
        Map<String, ProfileAnswer> input = ProfileAnswerInputs.toAnswers(catalog, request.answers());
        return profile.applyOnboardingStep(step, input, toChildren(request.children(), today), today);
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
