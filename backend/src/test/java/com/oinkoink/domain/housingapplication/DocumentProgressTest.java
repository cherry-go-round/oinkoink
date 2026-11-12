package com.oinkoink.domain.housingapplication;

import static com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentCheckState.PREPARED;
import static com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentCheckState.REPLACED_BY_MYMY;
import static com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentCheckState.UNPREPARED;
import static com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDecision.CONDITIONAL;
import static com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDecision.REQUIRED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentProgress;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentProgress.CheckTarget;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentProgress.GroupProgress;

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
            new CheckTarget("EXTERNAL_ISSUE", REQUIRED, PREPARED),
            new CheckTarget("EXTERNAL_ISSUE", REQUIRED, UNPREPARED),
            new CheckTarget("MYMY", REQUIRED, REPLACED_BY_MYMY)));

        assertThat(progress.prepared()).isEqualTo(2);
        assertThat(progress.total()).isEqualTo(3);
    }

    @Test
    void conditionalDocumentsCountOnlyOnceChecked() {
        DocumentProgress progress = DocumentProgress.count(List.of(
            new CheckTarget("NOTICE_FORM", REQUIRED, UNPREPARED),
            new CheckTarget("NOTICE_FORM", CONDITIONAL, UNPREPARED),
            new CheckTarget("SELF", CONDITIONAL, UNPREPARED),
            new CheckTarget("EXTERNAL_ISSUE", CONDITIONAL, PREPARED)));

        assertThat(progress.prepared()).isEqualTo(1);
        assertThat(progress.total()).isEqualTo(2);
        assertThat(progress.groups()).extracting(GroupProgress::group, GroupProgress::prepared, GroupProgress::total)
            .containsExactly(tuple("NOTICE_FORM", 0, 1), tuple("EXTERNAL_ISSUE", 1, 1));
    }

    @Test
    void groupsKeepTheirFirstOrderAndAddUpToTheTotal() {
        DocumentProgress progress = DocumentProgress.count(List.of(
            new CheckTarget("POST_FORM", REQUIRED, UNPREPARED),
            new CheckTarget("EXTERNAL_ISSUE", REQUIRED, PREPARED),
            new CheckTarget("EXTERNAL_ISSUE", REQUIRED, UNPREPARED),
            new CheckTarget("MYMY", REQUIRED, REPLACED_BY_MYMY)));

        assertThat(progress.groups()).extracting(GroupProgress::group, GroupProgress::prepared, GroupProgress::total)
            .containsExactly(tuple("POST_FORM", 0, 1), tuple("EXTERNAL_ISSUE", 1, 2), tuple("MYMY", 1, 1));
        assertThat(progress.groups().stream().mapToInt(GroupProgress::total).sum()).isEqualTo(progress.total());
    }
}
