package com.oinkoink.domain.member.profile.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest;
import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest.ChildInput;
import com.oinkoink.domain.member.profile.application.dto.response.ProfileChangePreviewResponse;
import com.oinkoink.domain.member.profile.application.dto.response.ProfileChangePreviewResponse.Change;
import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.OnboardingProfile;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.ProfileSection;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao.StoredChild;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao.StoredSection;

/**
 * 저장 전 확인(CHG). 한 단계의 수정 요청을 받아 저장하지 않고, 저장하면 바뀔 항목과 영향 공고 수만 돌려준다.
 * 바뀔 항목은 온보딩 저장과 같은 규칙({@link OnboardingProfile#applyStep})으로 계산해 앞선 답 때문에 함께 바뀌는
 * 후속 질문까지 반영한다. 판정도 저장도 하지 않는다.
 */
@Service
public class ProfileChangePreviewService {

    private final ProfileCatalog catalog;

    private final MemberProfileDao profileRepository;

    private final AffectedApplicationCountQueryRepository applicationCountQueryRepository;

    private final Clock clock;

    public ProfileChangePreviewService(ProfileCatalog catalog, MemberProfileDao profileRepository,
        AffectedApplicationCountQueryRepository applicationCountQueryRepository, Clock clock) {
        this.catalog = catalog;
        this.profileRepository = profileRepository;
        this.applicationCountQueryRepository = applicationCountQueryRepository;
        this.clock = clock;
    }

    /**
     * 저장하지 않고 이 단계 수정의 영향을 돌려준다.
     *
     * @param step 1~8
     */
    @Transactional(readOnly = true)
    public ProfileChangePreviewResponse previewChange(long memberId, int step, OnboardingStepServiceRequest request) {
        LocalDate today = LocalDate.now(clock);
        OnboardingProfile before = findOnboardingProfile(memberId);
        Map<String, ProfileAnswer> input = ProfileAnswerInputs.toAnswers(catalog, request.answers());
        OnboardingProfile after = before.applyStep(step, input, toChildren(request.children(), today), today);
        return new ProfileChangePreviewResponse(applicationCountQueryRepository.countActiveLinkedNotices(memberId),
            diff(before.getAnswers(), after.getAnswers()));
    }

    // 상태나 값이 바뀐 항목만. 입력일(asOf)만 다른 것은 값 변화가 아니므로 세지 않는다
    private static List<Change> diff(Map<String, ProfileAnswer> before, Map<String, ProfileAnswer> after) {
        List<Change> changes = new ArrayList<>();
        after.forEach((key, now) -> {
            ProfileAnswer was = before.getOrDefault(key, ProfileAnswer.notAnswered());
            if (was.state() != now.state() || !Objects.equals(was.value(), now.value())) {
                changes.add(new Change(key, was.state(), was.value(), now.state(), now.value()));
            }
        });
        return changes;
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
