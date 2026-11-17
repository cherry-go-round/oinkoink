package com.oinkoink.domain.member.profile.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.field.ProfileField;
import com.oinkoink.domain.member.profile.domain.field.ProfileSection;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;
import com.oinkoink.domain.member.profile.infrastructure.file.ColumnCatalogFileReader;
import com.oinkoink.domain.member.profile.infrastructure.file.QuestionCatalogFileReader;

/**
 * 프로필 루트가 엮는 변경 규칙(-675, ADR 0028): 온보딩 인원·자녀 목록에 사람 맞추기, 추가 질문 답과 출처 키, 세대원 카드.
 * 단계 안의 검사와 후속 질문 계산은 {@code OnboardingProfileTest}가 본다.
 */
class ProfileTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 11, 12);

    private static final ProfileCatalog CATALOG = ColumnCatalogFileReader.readProfileCatalog();

    private static final QuestionCatalog QUESTIONS = QuestionCatalogFileReader.readQuestionCatalog();

    private static final String IS_ADOPTED = "children[].is_adopted";

    private final Profile empty = profile(Map.of(), Set.of(), List.of());

    @Test
    void onboardingCountsAddAndRemoveOnboardingMembers() {
        ProfilePerson firstParent = onboardingMember(11, "PARENT", 1);
        ProfilePerson secondParent = onboardingMember(12, "PARENT", 2);
        ProfilePerson manual = manualMember(13, "PARENT");
        Profile stored = profile(coRegistered(Map.of("PARENT", 2)), Set.of(),
            List.of(firstParent, secondParent, manual));

        Profile reduced = stored.applyOnboardingStep(1, coRegistered(Map.of("PARENT", 1, "GRANDPARENT", 1)), null,
            TODAY);

        assertThat(reduced.getPersons()).as("줄인 관계는 뒤 번호부터 지우고 따로 사는 가족은 그대로")
            .startsWith(firstParent, manual)
            .doesNotContain(secondParent);
        ProfilePerson added = reduced.getPersons().get(2);
        assertThat(added.personId()).as("새 사람은 저장 전이라 id가 없다").isNull();
        assertThat(added.relation()).isEqualTo("GRANDPARENT");
        assertThat(added.slot()).isEqualTo(1);
        assertThat(added.getAnswer("is_resident_together")).isEqualTo(ProfileAnswer.answered(true));
    }

    @Test
    void childListKeepsMatchedChildAndReplacesOthers() {
        ProfilePerson kept = child(21, LocalDate.of(2020, 1, 1), true);
        ProfilePerson removed = child(22, LocalDate.of(2022, 2, 2), true);
        Profile stored = profile(Map.of("has_children", ProfileAnswer.answered(true)), Set.of(),
            List.of(kept, removed));

        Profile updated = stored.applyOnboardingStep(4, Map.of("has_children", ProfileAnswer.answered(true)),
            List.of(ChildProfile.of(LocalDate.of(2020, 1, 1), false, TODAY),
                ChildProfile.of(LocalDate.of(2024, 4, 4), true, TODAY)), TODAY);

        assertThat(updated.getPersons()).hasSize(2);
        ProfilePerson first = updated.getPersons().getFirst();
        assertThat(first.personId()).as("생년월일이 같은 자녀는 행을 남긴다").isEqualTo(21L);
        assertThat(first.getAnswer("is_resident_together")).isEqualTo(ProfileAnswer.answered(false));
        ProfilePerson second = updated.getPersons().get(1);
        assertThat(second.personId()).isNull();
        assertThat(second.toChild().birthDate()).isEqualTo(LocalDate.of(2024, 4, 4));
    }

    @Test
    void sameOnboardingAnswerChangesNothing() {
        Profile saved = empty.applyOnboardingStep(1, coRegistered(Map.of("PARENT", 1)), null, TODAY);

        Profile again = saved.applyOnboardingStep(1, coRegistered(Map.of("PARENT", 1)), null, TODAY);

        assertThat(again.findChangedAnswers(saved)).isEmpty();
        assertThat(again.getPersons()).isEqualTo(saved.getPersons());
    }

    @Test
    void questionAnswerGoesToThatPersonAndRecordsSourceKey() {
        ProfilePerson child = child(31, LocalDate.of(2020, 1, 1), true);
        Profile stored = profile(Map.of(), Set.of(), List.of(child, child(32, LocalDate.of(2021, 1, 1), true)));
        QuestionDefinition question = QUESTIONS.findQuestionByFieldKey(IS_ADOPTED).orElseThrow();

        Profile adopted = stored.answerQuestion(question, false, 31L,
            Map.of(IS_ADOPTED, ProfileAnswer.answered(true)), TODAY);
        Profile notAdopted = adopted.answerQuestion(question, false, 31L,
            Map.of(IS_ADOPTED, ProfileAnswer.answered(false)), TODAY);

        ProfilePerson answered = adopted.getPersons().getFirst();
        assertThat(answered.getAnswer("is_adopted")).isEqualTo(ProfileAnswer.answered(true));
        assertThat(answered.noticeAnsweredKeys()).containsExactly(IS_ADOPTED);
        assertThat(adopted.getPersons().get(1)).as("다른 자녀는 그대로").isEqualTo(stored.getPersons().get(1));
        assertThat(adopted.findChangedAnswers(stored)).as("본인 칸은 바뀌지 않는다").isEmpty();
        assertThat(notAdopted.getPersons().getFirst().getAnswer("adoption_date").state())
            .as("앞 칸이 아니요면 뒤 칸은 해당 없음").isEqualTo(AnswerState.NOT_APPLICABLE);
    }

    @Test
    void questionAnswerRejectsPersonOfAnotherProfile() {
        QuestionDefinition question = QUESTIONS.findQuestionByFieldKey(IS_ADOPTED).orElseThrow();

        assertThatThrownBy(() -> empty.answerQuestion(question, false, 99L,
            Map.of(IS_ADOPTED, ProfileAnswer.answered(true)), TODAY))
            .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void editedSelfAnswerStampsAmountDateAndLeavesNoticeSource() {
        String amountKey = CATALOG.findFields(ProfileSection.EXTRA).stream()
            .filter(ProfileField::hasAsOf)
            .map(ProfileField::key)
            .findFirst().orElseThrow();
        ProfileAnswer old = ProfileAnswer.answered(100L).withAsOf(LocalDate.of(2026, 9, 3));
        Profile stored = profile(Map.of(amountKey, old), Set.of(amountKey), List.of());

        Profile same = stored.applySelfAnswers(Map.of(amountKey, ProfileAnswer.answered(100L)), TODAY);
        Profile edited = stored.applySelfAnswers(Map.of(amountKey, ProfileAnswer.answered(200L)), TODAY);

        assertThat(same.getAnswer(amountKey)).as("값이 같으면 입력일을 둔다").isEqualTo(old);
        assertThat(same.getNoticeAnsweredKeys()).containsExactly(amountKey);
        assertThat(edited.getAnswer(amountKey)).isEqualTo(ProfileAnswer.answered(200L).withAsOf(TODAY));
        assertThat(edited.getNoticeAnsweredKeys()).as("내 정보에서 고친 칸은 공고에서 답한 칸이 아니다").isEmpty();
    }

    @Test
    void householdMemberCardFollowsOriginRules() {
        Profile stored = profile(Map.of(), Set.of(),
            List.of(onboardingMember(41, "PARENT", 1), manualMember(42, "GRANDPARENT"),
                child(43, LocalDate.of(2020, 1, 1), true)));
        HouseholdMember.Fields birthDateOnly = new HouseholdMember.Fields(
            ProfileAnswer.answered(LocalDate.of(1960, 1, 1)), ProfileAnswer.notAnswered());

        Profile updated = stored.updateHouseholdMember(41, "PARENT", birthDateOnly);
        HouseholdMember onboarding = updated.getHouseholdMember(41);
        assertThat(onboarding.birthDate()).isEqualTo(ProfileAnswer.answered(LocalDate.of(1960, 1, 1)));
        assertThat(onboarding.residentTogether()).as("온보딩 카드의 같은 등본은 늘 예").isEqualTo(
            ProfileAnswer.answered(true));

        assertThatThrownBy(() -> stored.updateHouseholdMember(41, "GRANDPARENT", birthDateOnly))
            .isInstanceOf(InvalidHouseholdMemberException.class);
        assertThatThrownBy(() -> stored.removeHouseholdMember(41))
            .isInstanceOf(HouseholdMemberNotDeletableException.class);
        assertThatThrownBy(() -> stored.getHouseholdMember(43)).as("자녀 행은 세대원이 아니다")
            .isInstanceOf(HouseholdMemberNotFoundException.class);
        assertThatThrownBy(() -> stored.addHouseholdMember("OTHER", birthDateOnly))
            .isInstanceOf(InvalidHouseholdMemberException.class);
        assertThat(stored.removeHouseholdMember(42).getPersons()).extracting(ProfilePerson::personId)
            .containsExactly(41L, 43L);
        assertThat(stored.addHouseholdMember("GRANDCHILD", birthDateOnly).getPersons()).last()
            .satisfies(added -> {
                assertThat(added.personId()).isNull();
                assertThat(added.origin()).isEqualTo(HouseholdMember.Origin.MANUAL);
            });
    }

    @Test
    void addingChildAnswersHasChildrenYes() {
        Profile added = empty.addChild(LocalDate.of(2020, 1, 1), true, TODAY);

        assertThat(added.getAnswer("has_children")).isEqualTo(ProfileAnswer.answered(true));
        assertThat(added.getPersons()).singleElement().satisfies(child -> assertThat(child.isChild()).isTrue());
        assertThatThrownBy(() -> empty.addChild(LocalDate.of(2020, 1, 1), null, TODAY))
            .as("출생한 자녀는 같은 세대 여부가 필요하다")
            .isInstanceOf(InvalidHouseholdMemberException.class);
    }

    private static Profile profile(Map<String, ProfileAnswer> answers, Set<String> noticeAnsweredKeys,
        List<ProfilePerson> persons) {
        return Profile.of(CATALOG, QUESTIONS, answers, noticeAnsweredKeys, persons);
    }

    // 1단계 「함께 등록된 사람」 세 칸. 관계는 인원을 준 관계다
    private static Map<String, ProfileAnswer> coRegistered(Map<String, Integer> counts) {
        return Map.of(
            "has_co_registered_members", ProfileAnswer.answered(true),
            "co_registered_relations", ProfileAnswer.answered(List.copyOf(counts.keySet())),
            "co_registered_counts", ProfileAnswer.answered(counts));
    }

    private static ProfilePerson onboardingMember(long personId, String relation, int slot) {
        return new ProfilePerson(personId, HouseholdPerson.Type.MEMBER, relation, HouseholdMember.Origin.ONBOARDING,
            slot, Map.of("is_resident_together", ProfileAnswer.answered(true)), Set.of());
    }

    private static ProfilePerson manualMember(long personId, String relation) {
        return new ProfilePerson(personId, HouseholdPerson.Type.MEMBER, relation, HouseholdMember.Origin.MANUAL,
            null, Map.of(), Set.of());
    }

    private static ProfilePerson child(long personId, LocalDate birthDate, boolean residentTogether) {
        return new ProfilePerson(personId, HouseholdPerson.Type.CHILD, null, null, null, Map.of(
            "birth_date", ProfileAnswer.answered(birthDate),
            "is_resident_together", ProfileAnswer.answered(residentTogether)), Set.of());
    }
}
