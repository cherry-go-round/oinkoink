package com.oinkoink.domain.housingapplication.applicationrecord.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

/** 신청 기록 루트가 상태 변경(B4)·제출(B5·B6)·서류 체크·수정(B12·B13)·삭제(B7)를 받아들이는 규칙. */
class HousingApplicationRecordTest {

    private static final ManualNotice MANUAL = new ManualNotice("직접 입력 공고", "LH", "https://example.com");

    @Test
    void progressStatusIsAcceptedWhenTheFlowAllowsIt() {
        StatusChange change = open(ApplicationStatus.SUBMITTED).changeStatus(ApplicationStatus.SELECTED,
            ApplicationFlow.STANDARD);

        assertThat(change.status()).isEqualTo(ApplicationStatus.SELECTED);
        assertThat(change.completed()).isFalse();
        assertThat(change.terminationReason()).isNull();
        assertThat(change.changed()).isTrue();
        assertThat(change.entersSelection()).isTrue();
        assertThat(change.entersContract()).isFalse();
    }

    @Test
    void progressStatusOutsideTheFlowIsRejected() {
        HousingApplicationRecord record = open(ApplicationStatus.SUBMITTED);

        assertThatThrownBy(() -> record.changeStatus(ApplicationStatus.HOUSING_SELECTED, ApplicationFlow.STANDARD))
            .isInstanceOf(StatusNotInFlowException.class);
        assertThatThrownBy(() -> record.changeStatus(ApplicationStatus.DOCUMENT_TARGET,
            ApplicationFlow.STANDARD_NO_DOC_TARGET)).isInstanceOf(StatusNotInFlowException.class);
    }

    @Test
    void anyProgressStatusIsAcceptedWithoutAFlow() {
        HousingApplicationRecord record = open(ApplicationStatus.UNKNOWN);

        for (ApplicationStatus status : ApplicationStatus.values()) {
            assertThat(record.changeStatus(status, null).status()).isEqualTo(status);
        }
    }

    @Test
    void sameProgressStatusChangesNothing() {
        StatusChange change = open(ApplicationStatus.SELECTED).changeStatus(ApplicationStatus.SELECTED,
            ApplicationFlow.STANDARD);

        assertThat(change.changed()).isFalse();
        assertThat(change.entersSelection()).isFalse();
    }

    @Test
    void closedRecordMovesBackToProgress() {
        HousingApplicationRecord record = closed(ApplicationStatus.SUBMITTED, TerminationReason.WITHDRAWN);

        StatusChange change = record.changeStatus(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD);

        assertThat(change.completed()).isFalse();
        assertThat(change.terminationReason()).isNull();
        assertThat(change.changed()).isTrue();
    }

    @Test
    void enteringContractAddsAContractFact() {
        StatusChange change = open(ApplicationStatus.SELECTED).changeStatus(ApplicationStatus.CONTRACTED,
            ApplicationFlow.STANDARD);

        assertThat(change.entersContract()).isTrue();
        assertThat(change.entersSelection()).isFalse();
    }

    @Test
    void closeKeepsTheLastProgressStatus() {
        StatusChange change = open(ApplicationStatus.RESERVE).close(TerminationReason.NOT_SELECTED);

        assertThat(change.status()).isEqualTo(ApplicationStatus.RESERVE);
        assertThat(change.completed()).isTrue();
        assertThat(change.terminationReason()).isEqualTo(TerminationReason.NOT_SELECTED);
        assertThat(change.changed()).isTrue();
        assertThat(change.entersSelection()).isFalse();
    }

    @Test
    void closeNeedsAReason() {
        // null을 전달했을 때 예외가 발생하는지 검증한다.
        //noinspection DataFlowIssue
        assertThatThrownBy(() -> open(ApplicationStatus.SUBMITTED).close(null))
            .isInstanceOf(InvalidApplicationRecordException.class);
    }

    @Test
    void closingAgainWithTheSameReasonChangesNothing() {
        StatusChange change = closed(ApplicationStatus.SUBMITTED, TerminationReason.OTHER)
            .close(TerminationReason.OTHER);

        assertThat(change.changed()).isFalse();
    }

    @Test
    void contractCompletionClosesOnlyAContractedRecordWithoutAReason() {
        StatusChange change = open(ApplicationStatus.CONTRACTED).closeAsContracted();

        assertThat(change.status()).isEqualTo(ApplicationStatus.CONTRACTED);
        assertThat(change.completed()).isTrue();
        assertThat(change.terminationReason()).isNull();
        assertThat(change.entersContract()).isFalse();

        assertThatThrownBy(() -> open(ApplicationStatus.SELECTED).closeAsContracted())
            .isInstanceOf(StatusNotInFlowException.class);
    }

    @Test
    void closedRecordRejectsSubmissionsAndDocumentChecks() {
        assertThatCode(() -> open(ApplicationStatus.SUBMITTED).verifyOpen()).doesNotThrowAnyException();
        assertThatThrownBy(() -> closed(ApplicationStatus.SUBMITTED, TerminationReason.WITHDRAWN).verifyOpen())
            .isInstanceOf(ApplicationClosedException.class);
    }

    @Test
    void submittedStageRejectsDocumentChecks() {
        HousingApplicationRecord record = record(ApplicationStatus.DOCUMENT_TARGET, false, null,
            Set.of(SubmissionStage.REVIEW));

        assertThatThrownBy(() -> record.verifyStageNotSubmitted(DocumentStage.REVIEW))
            .isInstanceOf(DocumentStageSubmittedException.class);
        assertThatCode(() -> record.verifyStageNotSubmitted(DocumentStage.CONTRACT)).doesNotThrowAnyException();
    }

    @Test
    void onlyAClosedRecordCanBeDeleted() {
        assertThatThrownBy(() -> open(ApplicationStatus.SUBMITTED).verifyDeletable())
            .isInstanceOf(ApplicationNotClosedException.class);
        assertThatCode(() -> closed(ApplicationStatus.SUBMITTED, TerminationReason.OTHER).verifyDeletable())
            .doesNotThrowAnyException();
    }

    @Test
    void answersAreEditedOnlyOnALinkedRecord() {
        assertThat(open(ApplicationStatus.SUBMITTED).linkedNoticeId()).isEqualTo("N-1");
        assertThatThrownBy(() -> manual().linkedNoticeId()).isInstanceOf(InvalidApplicationRecordException.class);
    }

    @Test
    void manualNoticeIsEditedOnlyOnAManualRecord() {
        assertThatCode(() -> manual().verifyManual()).doesNotThrowAnyException();
        assertThatThrownBy(() -> open(ApplicationStatus.SUBMITTED).verifyManual())
            .isInstanceOf(InvalidApplicationRecordException.class);
    }

    @Test
    void sameManualNoticeIsNotSavedAgain() {
        HousingApplicationRecord record = manual();

        assertThat(record.hasManualNotice(new ManualNotice("직접 입력 공고", "LH", "https://example.com"))).isTrue();
        assertThat(record.hasManualNotice(new ManualNotice("직접 입력 공고", null, "https://example.com"))).isFalse();
    }

    private static HousingApplicationRecord open(ApplicationStatus status) {
        return record(status, false, null, Set.of());
    }

    private static HousingApplicationRecord closed(ApplicationStatus status, TerminationReason reason) {
        return record(status, true, reason, Set.of());
    }

    private static HousingApplicationRecord record(ApplicationStatus status, boolean completed,
        @Nullable TerminationReason reason, Set<SubmissionStage> submitted) {
        return new HousingApplicationRecord(1L, "N-1", null, status, completed, reason, submitted);
    }

    private static HousingApplicationRecord manual() {
        return new HousingApplicationRecord(2L, null, MANUAL, ApplicationStatus.SUBMITTED, false, null, Set.of());
    }
}
