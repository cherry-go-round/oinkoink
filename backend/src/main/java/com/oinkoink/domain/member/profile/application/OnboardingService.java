package com.oinkoink.domain.member.profile.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.member.application.MemberInputVersionService;
import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest;
import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest.ChildInput;
import com.oinkoink.domain.member.profile.application.dto.request.ProfileEditServiceRequest;
import com.oinkoink.domain.member.profile.application.dto.response.ProfileResponse;
import com.oinkoink.domain.member.profile.application.exception.OnboardingIncompleteException;
import com.oinkoink.domain.member.profile.domain.ChildListChange;
import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.OnboardingProfile;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.ProfileSection;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao.StoredChild;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao.StoredSection;

/**
 * 온보딩 단계 저장·완료(명세 U1·U2)와 내 정보 영역 수정(CHG). 저장 순서: 검사·후속 상태 다시 계산(도메인) → 바뀐 표만 저장 →
 * 이력 대상 칸의 시점별 값 남기기(-578) → 관계별 인원에 세대원 행 맞추기(-455) → (내 정보) 추가 질문 칸 저장 → 실제로 바뀌었으면 입력 버전 +1 한 번.
 * 저장할 때 판정은 돌리지 않는다.
 */
@Service
public class OnboardingService {

    private static final String CO_REGISTERED_COUNTS = "co_registered_counts";

    private final ProfileCatalog catalog;

    private final MemberProfileDao profileRepository;

    private final MemberInputVersionService inputVersionService;

    private final ProfileQueryService profileQueryService;

    private final HouseholdMemberService householdMemberService;

    private final QuestionCatalog questionCatalog;

    private final QuestionAnswerConverter questionAnswerConverter;

    private final ProfileAnswerWriter profileAnswerWriter;

    private final ProfileFactHistoryWriter factHistoryWriter;

    private final Clock clock;

    public OnboardingService(
        ProfileCatalog catalog,
        MemberProfileDao profileRepository,
        MemberInputVersionService inputVersionService,
        ProfileQueryService profileQueryService,
        HouseholdMemberService householdMemberService,
        QuestionCatalog questionCatalog,
        QuestionAnswerConverter questionAnswerConverter,
        ProfileAnswerWriter profileAnswerWriter,
        ProfileFactHistoryWriter factHistoryWriter,
        Clock clock) {
        this.catalog = catalog;
        this.profileRepository = profileRepository;
        this.inputVersionService = inputVersionService;
        this.profileQueryService = profileQueryService;
        this.householdMemberService = householdMemberService;
        this.questionCatalog = questionCatalog;
        this.questionAnswerConverter = questionAnswerConverter;
        this.profileAnswerWriter = profileAnswerWriter;
        this.factHistoryWriter = factHistoryWriter;
        this.clock = clock;
    }

    /**
     * 한 단계의 답을 저장하고 저장 후 프로필을 돌려준다. 같은 답을 다시 보내면 아무것도 바꾸지 않는다.
     *
     * @param step 1~8
     */
    @Transactional
    public ProfileResponse saveOnboardingStep(long memberId, int step, OnboardingStepServiceRequest request) {
        if (updateStepAnswers(memberId, step, request, LocalDate.now(clock))) {
            inputVersionService.increaseInputVersion(memberId);
        }
        return profileQueryService.getProfile(memberId);
    }

    /**
     * 내 정보 한 영역을 고쳐 저장하고 저장 후 프로필을 돌려준다. 온보딩 칸은 온보딩 단계 저장과 같게 저장하고, 고친 추가 질문
     * 칸을 이어서 저장한다. 같은 답을 다시 보내면 아무것도 바꾸지 않는다.
     *
     * @param step 1~8
     */
    @Transactional
    public ProfileResponse saveProfileStep(long memberId, int step, ProfileEditServiceRequest request) {
        LocalDate today = LocalDate.now(clock);
        // 추가 질문 칸을 먼저 검사해 잘못된 요청이면 아무것도 저장하지 않는다
        Map<String, ProfileAnswer> additionalAnswers = ProfileAdditionalAnswerInputs.toAnswers(catalog,
            questionCatalog, questionAnswerConverter, request.additionalAnswers(), today);
        boolean changed = updateStepAnswers(memberId, step, request.step(), today);
        changed |= profileAnswerWriter.updateSelfAnswers(memberId, additionalAnswers);
        if (changed) {
            inputVersionService.increaseInputVersion(memberId);
        }
        return profileQueryService.getProfile(memberId);
    }

    // 한 단계의 온보딩 칸·자녀를 저장한다. 입력 버전은 부르는 쪽이 올린다. 값이나 자녀가 바뀌었으면 true
    private boolean updateStepAnswers(long memberId, int step, OnboardingStepServiceRequest request,
        LocalDate today) {
        Map<Long, ChildProfile> storedChildren = findStoredChildren(memberId);
        OnboardingProfile before = findOnboardingProfile(memberId, storedChildren);
        Map<String, ProfileAnswer> input = ProfileAnswerInputs.toAnswers(catalog, request.answers());
        OnboardingProfile after = before.applyStep(step, input, toChildren(request.children(), today), today);

        boolean changed = false;
        if (!after.hasSameAnswers(before)) {
            profileRepository.saveSection(memberId, ProfileSection.BASIC, after.getAnswers());
            factHistoryWriter.record(memberId, before.getAnswers(), after.getAnswers(), today);
            householdMemberService.matchOnboardingMembers(memberId,
                Objects.requireNonNull(after.getAnswers().get(CO_REGISTERED_COUNTS)));
            changed = true;
        }
        if (!after.hasSameChildren(before)) {
            profileRepository.updateChildren(memberId, ChildListChange.compare(storedChildren, after.getChildren()));
            changed = true;
        }
        return changed;
    }

    /**
     * 최종 확인 「확인했어요」. 모든 질문을 지나왔으면 완료 시각을 기록한다. 이미 완료했으면 그대로 성공한다.
     * 값이 바뀌지 않으므로 입력 버전은 올리지 않는다.
     *
     * @throws OnboardingIncompleteException 답하지 않은 질문이 남았을 때
     */
    @Transactional
    public ProfileResponse completeOnboarding(long memberId) {
        Integer resumeStep = findOnboardingProfile(memberId, findStoredChildren(memberId)).findResumeStep();
        if (resumeStep != null) {
            throw new OnboardingIncompleteException(resumeStep);
        }
        profileRepository.saveOnboardingCompleted(memberId);
        return profileQueryService.getProfile(memberId);
    }

    private OnboardingProfile findOnboardingProfile(long memberId, Map<Long, ChildProfile> storedChildren) {
        Map<String, ProfileAnswer> stored = profileRepository.findSection(memberId, ProfileSection.BASIC)
            .map(StoredSection::answers)
            .orElse(Map.of());
        return OnboardingProfile.of(catalog, stored, List.copyOf(storedChildren.values()));
    }

    // 자녀 행 id → 자녀, 등록 순서. 자녀 목록을 다시 저장할 때 행을 유지하며 맞추는 데 쓴다
    private Map<Long, ChildProfile> findStoredChildren(long memberId) {
        Map<Long, ChildProfile> children = new LinkedHashMap<>();
        for (StoredChild stored : profileRepository.findChildren(memberId)) {
            children.put(stored.personId(), stored.child());
        }
        return children;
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
