package com.oinkoink.domain.member.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.application.dto.response.ProfileResponse;
import com.oinkoink.domain.member.domain.profile.AnswerState;
import com.oinkoink.domain.member.domain.profile.ChildProfile;
import com.oinkoink.domain.member.domain.profile.OnboardingProfile;
import com.oinkoink.domain.member.domain.profile.ProfileAnswer;
import com.oinkoink.domain.member.domain.profile.ProfileCatalog;
import com.oinkoink.domain.member.domain.profile.ProfileField;
import com.oinkoink.domain.member.domain.profile.ProfileSection;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository.ProfileStatus;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository.StoredChild;
import com.oinkoink.domain.member.infrastructure.persistence.MemberProfileRepository.StoredSection;

/**
 * 내 프로필 조회(명세 U3). 온보딩 단계별 항목의 값·상태·출처와 「공고에서 답한 정보」를 조립한다.
 */
@Service
public class ProfileQueryService {

    private static final List<String> CATEGORIES = List.of(
        "BASIC", "STUDY_JOB", "MARRIAGE", "CHILDREN", "HOUSING", "INCOME_ASSETS", "WELFARE", "SUBSCRIPTION");

    private static final String ONBOARDING = "ONBOARDING";

    private static final String NOTICE = "NOTICE";

    private final ProfileCatalog catalog;

    private final MemberProfileRepository profileRepository;

    private final Clock clock;

    public ProfileQueryService(ProfileCatalog catalog, MemberProfileRepository profileRepository, Clock clock) {
        this.catalog = catalog;
        this.profileRepository = profileRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public ProfileResponse getProfile(long memberId) {
        LocalDate today = LocalDate.now(clock);
        StoredSection basic = findSection(memberId, ProfileSection.BASIC);
        List<StoredChild> storedChildren = profileRepository.findChildren(memberId);
        OnboardingProfile onboarding = OnboardingProfile.of(catalog, basic.answers(),
            storedChildren.stream().map(StoredChild::child).toList());
        ProfileStatus status = profileRepository.findStatus(memberId).orElse(new ProfileStatus(null, null));

        List<ProfileResponse.Category> categories = new ArrayList<>();
        for (int step = 1; step <= ProfileCatalog.ONBOARDING_STEPS; step++) {
            List<ProfileResponse.Item> items = catalog.findOnboardingFields(step).stream()
                .map(field -> toItem(field, onboarding.getAnswers(), basic.noticeAnsweredKeys()))
                .toList();
            categories.add(new ProfileResponse.Category(step, CATEGORIES.get(step - 1), items));
        }
        List<ProfileResponse.Child> children = storedChildren.stream()
            .map(stored -> toChild(stored, today))
            .toList();
        return new ProfileResponse(status.completedAt() != null, onboarding.findResumeStep(), status.updatedAt(),
            categories, children, findNoticeAnswers(memberId, basic), findAdditionalAnswers(memberId, basic));
    }

    /** 본인 추가 질문 칸 중 미입력이 아닌 항목. 온보딩 칸·공고 전용 칸은 카탈로그 프로필 칸이 아니거나 온보딩 칸이라 빠진다 */
    private List<ProfileResponse.Item> findAdditionalAnswers(long memberId, StoredSection basic) {
        List<ProfileResponse.Item> items = new ArrayList<>();
        addAdditionalItems(items, ProfileSection.BASIC, basic);
        addAdditionalItems(items, ProfileSection.EXTRA, findSection(memberId, ProfileSection.EXTRA));
        addAdditionalItems(items, ProfileSection.CHECKLIST, findSection(memberId, ProfileSection.CHECKLIST));
        return items;
    }

    private void addAdditionalItems(List<ProfileResponse.Item> items, ProfileSection section, StoredSection stored) {
        catalog.findFields(section).stream()
            .filter(field -> !field.isOnboarding())
            .map(field -> toItem(field, stored.answers(), stored.noticeAnsweredKeys()))
            .filter(item -> item.state() != AnswerState.NOT_ANSWERED)
            .forEach(items::add);
    }

    /** 공고 화면에서 답한 항목. 출처 키가 있는 항목만 모은다 */
    private List<ProfileResponse.Item> findNoticeAnswers(long memberId, StoredSection basic) {
        List<ProfileResponse.Item> items = new ArrayList<>();
        addNoticeItems(items, ProfileSection.BASIC, basic);
        addNoticeItems(items, ProfileSection.EXTRA, findSection(memberId, ProfileSection.EXTRA));
        addNoticeItems(items, ProfileSection.CHECKLIST, findSection(memberId, ProfileSection.CHECKLIST));
        return items;
    }

    private void addNoticeItems(List<ProfileResponse.Item> items, ProfileSection section, StoredSection stored) {
        catalog.findFields(section).stream()
            .filter(field -> stored.noticeAnsweredKeys().contains(field.key()))
            .forEach(field -> items.add(toItem(field, stored.answers(), stored.noticeAnsweredKeys())));
    }

    private StoredSection findSection(long memberId, ProfileSection section) {
        return profileRepository.findSection(memberId, section).orElse(new StoredSection(Map.of(), List.of()));
    }

    private static ProfileResponse.Item toItem(ProfileField field, Map<String, ProfileAnswer> answers,
        List<String> noticeAnsweredKeys) {
        ProfileAnswer answer = answers.getOrDefault(field.key(), ProfileAnswer.notAnswered());
        String source = noticeAnsweredKeys.contains(field.key()) ? NOTICE : ONBOARDING;
        return new ProfileResponse.Item(field.key(), answer.state(), answer.value(), answer.asOf(), source);
    }

    private static ProfileResponse.Child toChild(StoredChild stored, LocalDate today) {
        ChildProfile child = stored.child();
        return new ProfileResponse.Child(stored.personId(), child.birthDate(), child.isFetus(today),
            child.residentTogether(), child.residentTogetherState());
    }
}
