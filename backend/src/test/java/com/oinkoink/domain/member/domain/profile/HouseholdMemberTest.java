package com.oinkoink.domain.member.domain.profile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.domain.profile.HouseholdMember.Origin;

/**
 * 세대원 카드 번호·이름과 카드 칸 입력 규칙(-455 「명세에 더할 규칙」).
 */
class HouseholdMemberTest {

    @Test
    void cardsAreNumberedOnboardingFirstWithinRelation() {
        HouseholdMember manualParent = member(30, "PARENT", Origin.MANUAL, null);
        HouseholdMember grandparent = member(20, "GRANDPARENT", Origin.ONBOARDING, 1);
        HouseholdMember parentTwo = member(12, "PARENT", Origin.ONBOARDING, 2);
        HouseholdMember parentOne = member(11, "PARENT", Origin.ONBOARDING, 1);

        List<HouseholdMember.Numbered> cards =
            HouseholdMember.number(List.of(manualParent, grandparent, parentTwo, parentOne));

        assertThat(cards).extracting(HouseholdMember.Numbered::label)
            .containsExactly("부모 1", "부모 2", "부모 3", "조부모 1");
        assertThat(cards).extracting(card -> card.member().personId()).containsExactly(11L, 12L, 30L, 20L);
    }

    @Test
    void onboardingCardIsLockedAndManualCardIsDeletable() {
        HouseholdMember onboarding = member(11, "PARENT", Origin.ONBOARDING, 1);
        HouseholdMember manual = member(30, "PARENT", Origin.MANUAL, null);

        assertThat(onboarding.isRelationLocked()).isTrue();
        assertThat(onboarding.isDeletable()).isFalse();
        assertThat(manual.isRelationLocked()).isFalse();
        assertThat(manual.isDeletable()).isTrue();
        assertThat(onboarding.isComplete()).as("생년월일 미답").isFalse();
    }

    @Test
    void emptyFieldIsNotAnsweredAndStateMustMatchValue() {
        HouseholdMember.Fields fields = HouseholdMember.Fields.of(AnswerState.UNKNOWN, null, null, null);

        assertThat(fields.birthDate()).isEqualTo(ProfileAnswer.unknown());
        assertThat(fields.residentTogether()).isEqualTo(ProfileAnswer.notAnswered());
        assertThatThrownBy(() -> HouseholdMember.Fields.of(AnswerState.ANSWERED, null, null, null))
            .isInstanceOf(InvalidHouseholdMemberException.class);
        assertThatThrownBy(() -> HouseholdMember.Fields.of(AnswerState.NOT_APPLICABLE, null, null, null))
            .isInstanceOf(InvalidHouseholdMemberException.class);
        assertThatThrownBy(() -> HouseholdMember.Fields.of(AnswerState.UNKNOWN, LocalDate.of(1960, 1, 1), null, null))
            .isInstanceOf(InvalidHouseholdMemberException.class);
    }

    private static HouseholdMember member(long personId, String relation, Origin origin, Integer slot) {
        return new HouseholdMember(personId, relation, origin, slot, ProfileAnswer.notAnswered(),
            ProfileAnswer.answered(true));
    }
}
