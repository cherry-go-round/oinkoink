package com.oinkoink.domain.preparation;

import static com.oinkoink.domain.preparation.domain.DocumentCheckState.PREPARED;
import static com.oinkoink.domain.preparation.domain.DocumentCheckState.REPLACED_BY_MYMY;
import static com.oinkoink.domain.preparation.domain.DocumentCheckState.UNPREPARED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.preparation.domain.DocumentProgress;
import com.oinkoink.domain.preparation.domain.DocumentProgress.CheckTarget;
import com.oinkoink.domain.preparation.domain.DocumentProgress.GroupProgress;

class DocumentProgressTest {

    @Test
    void noTargetsIsZeroOverZeroWithoutGroups() {
        DocumentProgress progress = DocumentProgress.count(List.of());

        assertThat(progress.prepared()).isZero();
        assertThat(progress.total()).isZero();
        assertThat(progress.groups()).isEmpty();
    }

    @Test
    void preparedAndMyMyCountButUnpreparedDoesNot() {
        DocumentProgress progress = DocumentProgress.count(List.of(
            new CheckTarget("EXTERNAL_ISSUE", PREPARED),
            new CheckTarget("EXTERNAL_ISSUE", UNPREPARED),
            new CheckTarget("MYMY", REPLACED_BY_MYMY)));

        assertThat(progress.prepared()).isEqualTo(2);
        assertThat(progress.total()).isEqualTo(3);
    }

    @Test
    void groupsKeepTheirFirstOrderAndAddUpToTheTotal() {
        DocumentProgress progress = DocumentProgress.count(List.of(
            new CheckTarget("POST_FORM", UNPREPARED),
            new CheckTarget("EXTERNAL_ISSUE", PREPARED),
            new CheckTarget("EXTERNAL_ISSUE", UNPREPARED),
            new CheckTarget("MYMY", REPLACED_BY_MYMY)));

        assertThat(progress.groups()).extracting(GroupProgress::group, GroupProgress::prepared, GroupProgress::total)
            .containsExactly(tuple("POST_FORM", 0, 1), tuple("EXTERNAL_ISSUE", 1, 2), tuple("MYMY", 1, 1));
        assertThat(progress.groups().stream().mapToInt(GroupProgress::total).sum()).isEqualTo(progress.total());
    }
}
