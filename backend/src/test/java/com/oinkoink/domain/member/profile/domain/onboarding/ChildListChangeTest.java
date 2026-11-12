package com.oinkoink.domain.member.profile.domain.onboarding;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ChildProfile;

/**
 * 온보딩 자녀 목록을 다시 저장할 때 행을 유지하며 맞추기(-455 D3: 생년월일로 짝짓기).
 */
class ChildListChangeTest {

    private static final ChildProfile FIRST = child("2018-01-01", true);

    private static final ChildProfile SECOND = child("2020-03-12", true);

    private static final ChildProfile THIRD = child("2022-07-07", false);

    @Test
    void removingMiddleChildKeepsOthersRows() {
        ChildListChange change = ChildListChange.compare(stored(FIRST, SECOND, THIRD), List.of(FIRST, THIRD));

        assertThat(change.toDelete()).containsExactly(2L);
        assertThat(change.toAdd()).isEmpty();
        assertThat(change.toUpdate()).isEmpty();
    }

    @Test
    void sameListChangesNothing() {
        assertThat(ChildListChange.compare(stored(FIRST, SECOND), List.of(FIRST, SECOND)).isEmpty()).isTrue();
    }

    @Test
    void residentChangeUpdatesInPlace() {
        ChildProfile moved = child("2020-03-12", false);

        ChildListChange change = ChildListChange.compare(stored(FIRST, SECOND), List.of(FIRST, moved));

        assertThat(change.toUpdate()).containsExactly(Map.entry(2L, moved));
        assertThat(change.toAdd()).isEmpty();
        assertThat(change.toDelete()).isEmpty();
    }

    @Test
    void twinsMatchInRegisteredOrder() {
        ChildProfile twin = child("2021-05-05", true);

        ChildListChange change = ChildListChange.compare(stored(twin, twin), List.of(twin));

        assertThat(change.toDelete()).containsExactly(2L);
    }

    @Test
    void changedBirthDateIsAnotherChild() {
        ChildProfile corrected = child("2018-01-02", true);

        ChildListChange change = ChildListChange.compare(stored(FIRST), List.of(corrected));

        assertThat(change.toDelete()).containsExactly(1L);
        assertThat(change.toAdd()).containsExactly(corrected);
    }

    // 행 id는 등록 순서대로 1, 2, 3
    private static Map<Long, ChildProfile> stored(ChildProfile... children) {
        Map<Long, ChildProfile> stored = new LinkedHashMap<>();
        for (int i = 0; i < children.length; i++) {
            stored.put((long) i + 1, children[i]);
        }
        return stored;
    }

    private static ChildProfile child(String birthDate, boolean residentTogether) {
        return new ChildProfile(LocalDate.parse(birthDate), residentTogether, AnswerState.ANSWERED);
    }
}
