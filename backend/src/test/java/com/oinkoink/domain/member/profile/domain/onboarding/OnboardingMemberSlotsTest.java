package com.oinkoink.domain.member.profile.domain.onboarding;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileValueType;
import com.oinkoink.domain.member.profile.domain.onboarding.OnboardingMemberSlots.Change;
import com.oinkoink.domain.member.profile.domain.onboarding.OnboardingMemberSlots.Row;
import com.oinkoink.domain.member.profile.domain.onboarding.OnboardingMemberSlots.Slot;

/**
 * 관계별 인원 → 온보딩 출처 세대원 행 맞추기(-455 계획서 「행 맞추기 규칙」 표 한 줄씩).
 */
class OnboardingMemberSlotsTest {

    @Test
    void firstSaveCreatesOneRowPerPerson() {
        Change change = OnboardingMemberSlots.compare(counts(2, 1, 0, 0), List.of());

        assertThat(change.toAdd()).containsExactlyInAnyOrder(
            new Slot("PARENT", 1), new Slot("PARENT", 2), new Slot("GRANDPARENT", 1));
        assertThat(change.toDelete()).isEmpty();
    }

    @Test
    void increaseAddsOnlyLaterSlots() {
        Change change = OnboardingMemberSlots.compare(counts(0, 2, 0, 0), List.of(new Row(11, "GRANDPARENT", 1)));

        assertThat(change.toAdd()).containsExactly(new Slot("GRANDPARENT", 2));
        assertThat(change.toDelete()).isEmpty();
    }

    @Test
    void decreaseDeletesFromTheBack() {
        List<Row> rows = List.of(new Row(11, "GRANDPARENT", 1), new Row(12, "GRANDPARENT", 2));

        Change change = OnboardingMemberSlots.compare(counts(0, 1, 0, 0), rows);

        assertThat(change.toAdd()).isEmpty();
        assertThat(change.toDelete()).containsExactly(12L);
    }

    @Test
    void removedRelationDeletesItsRows() {
        List<Row> rows = List.of(new Row(11, "PARENT", 1), new Row(12, "GRANDCHILD", 1));

        Change change = OnboardingMemberSlots.compare(counts(1, 0, 0, 0), rows);

        assertThat(change.toDelete()).containsExactly(12L);
    }

    @Test
    void notApplicableDeletesAllOnboardingRows() {
        List<Row> rows = List.of(new Row(11, "PARENT", 1), new Row(12, "PARENT", 2));

        Change change = OnboardingMemberSlots.compare(ProfileAnswer.notApplicable(ProfileValueType.COUNTS), rows);

        assertThat(change.toDelete()).containsExactly(11L, 12L);
    }

    @Test
    void unknownOrPendingKeepsRows() {
        List<Row> rows = List.of(new Row(11, "PARENT", 1));

        assertThat(OnboardingMemberSlots.compare(ProfileAnswer.unknown(), rows).isEmpty()).isTrue();
        assertThat(OnboardingMemberSlots.compare(ProfileAnswer.notAnswered(), rows).isEmpty()).isTrue();
    }

    @Test
    void sameCountsChangeNothing() {
        List<Row> rows = List.of(new Row(11, "PARENT", 1), new Row(12, "PARENT", 2));

        assertThat(OnboardingMemberSlots.compare(counts(2, 0, 0, 0), rows).isEmpty()).isTrue();
    }

    private static ProfileAnswer counts(int parents, int grandparents, int spouseParents, int grandchildren) {
        return ProfileAnswer.answered(Map.of("PARENT", parents, "GRANDPARENT", grandparents,
            "SPOUSE_PARENT_OR_GRANDPARENT", spouseParents, "GRANDCHILD", grandchildren));
    }
}
