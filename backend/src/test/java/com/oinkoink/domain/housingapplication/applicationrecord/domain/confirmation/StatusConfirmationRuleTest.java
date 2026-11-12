package com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.SubmissionStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.StatusConfirmationRule.Situation;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.StatusConfirmationRule.StatusConfirmation;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;

/** PRE-04 확인 건 표의 행마다 확인 건·선택지를 본다. 날짜가 지나도 상태를 정하지 않고 묻기만 한다. */
class StatusConfirmationRuleTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 8);

    private static final ScheduleEntry DOC_TARGET_PASSED = day("DOC_TARGET_ANNOUNCE", null, "2026-11-01");
    private static final ScheduleEntry DOC_SUBMIT_PASSED = new ScheduleEntry("DOC_SUBMIT", null, "FIXED",
        LocalDate.of(2026, 11, 2), LocalTime.of(10, 0), LocalDate.of(2026, 11, 4), LocalTime.of(17, 0), "서류제출");
    private static final ScheduleEntry WINNER_PASSED = day("WINNER_ANNOUNCE", null, "2026-11-05");
    private static final ScheduleEntry CONTRACT_PASSED = day("CONTRACT", null, "2026-11-07");
    private static final List<ScheduleEntry> ALL_PASSED = List.of(DOC_TARGET_PASSED, DOC_SUBMIT_PASSED,
        WINNER_PASSED, CONTRACT_PASSED);

    @Test
    void submittedAsksForTheNextResultOfItsFlow() {
        StatusConfirmation docTarget = find(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD, false).orElseThrow();
        assertThat(docTarget.key()).isEqualTo(StatusConfirmationKey.DOC_TARGET_RESULT);
        assertThat(docTarget.key().value()).isEqualTo("SUBMITTED:DOC_TARGET_ANNOUNCE");
        assertThat(docTarget.answers()).containsExactly(ConfirmationAnswer.DOCUMENT_TARGET,
            ConfirmationAnswer.NOT_SELECTED, ConfirmationAnswer.NOT_YET);
        assertThat(docTarget.schedule().date()).isEqualTo(LocalDate.of(2026, 11, 1));

        StatusConfirmation winnerFirst = find(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD_NO_DOC_TARGET,
            false).orElseThrow();
        assertThat(winnerFirst.key()).isEqualTo(StatusConfirmationKey.WINNER_RESULT);
        assertThat(winnerFirst.answers()).containsExactly(ConfirmationAnswer.SELECTED, ConfirmationAnswer.RESERVE,
            ConfirmationAnswer.NOT_SELECTED, ConfirmationAnswer.NOT_YET);

        StatusConfirmation searching = find(ApplicationStatus.SUBMITTED, ApplicationFlow.HOUSING_SEARCH, false)
            .orElseThrow();
        assertThat(searching.key()).isEqualTo(StatusConfirmationKey.WINNER_RESULT);
        assertThat(searching.answers()).containsExactly(ConfirmationAnswer.HOUSING_SELECTED,
            ConfirmationAnswer.NOT_SELECTED, ConfirmationAnswer.NOT_YET);

        assertThat(find(ApplicationStatus.SUBMITTED, null, false)).isEmpty();
    }

    @Test
    void documentTargetAsksAboutSubmissionThenAboutTheResult() {
        StatusConfirmation submission = find(ApplicationStatus.DOCUMENT_TARGET, ApplicationFlow.STANDARD, false)
            .orElseThrow();
        assertThat(submission.key()).isEqualTo(StatusConfirmationKey.DOC_SUBMIT_CHECK);
        assertThat(submission.answers()).containsExactly(ConfirmationAnswer.SUBMITTED_DOCUMENTS,
            ConfirmationAnswer.NOT_SUBMITTED, ConfirmationAnswer.NOT_YET);
        assertThat(submission.schedule().point()).isEqualTo("END");
        assertThat(submission.schedule().date()).isEqualTo(LocalDate.of(2026, 11, 4));
        assertThat(submission.schedule().time()).isEqualTo(LocalTime.of(17, 0));

        StatusConfirmation result = find(ApplicationStatus.DOCUMENT_TARGET, ApplicationFlow.STANDARD, true)
            .orElseThrow();
        assertThat(result.key()).isEqualTo(StatusConfirmationKey.REVIEWED_WINNER_RESULT);
        assertThat(result.answers()).containsExactly(ConfirmationAnswer.SELECTED, ConfirmationAnswer.RESERVE,
            ConfirmationAnswer.NOT_SELECTED, ConfirmationAnswer.NOT_YET);

        assertThat(StatusConfirmationRule.find(situation(ApplicationStatus.DOCUMENT_TARGET, ApplicationFlow.STANDARD,
            null, true, List.of(DOC_SUBMIT_PASSED, day("WINNER_ANNOUNCE", null, "2026-11-30"))), TODAY)).isEmpty();
    }

    @Test
    void winnerFirstWinnerIsAskedAboutDocumentsBeforeTheContract() {
        StatusConfirmation documents = find(ApplicationStatus.SELECTED, ApplicationFlow.STANDARD_NO_DOC_TARGET,
            false).orElseThrow();
        assertThat(documents.key()).isEqualTo(StatusConfirmationKey.WINNER_DOC_SUBMIT_CHECK);
        assertThat(documents.answers()).containsExactly(ConfirmationAnswer.SUBMITTED_DOCUMENTS,
            ConfirmationAnswer.NOT_SUBMITTED, ConfirmationAnswer.NOT_YET);

        StatusConfirmation contract = find(ApplicationStatus.SELECTED, ApplicationFlow.STANDARD_NO_DOC_TARGET, true)
            .orElseThrow();
        assertThat(contract.key()).isEqualTo(StatusConfirmationKey.WINNER_CONTRACT_CHECK);
        assertThat(contract.answers()).containsExactly(ConfirmationAnswer.CONTRACTED, ConfirmationAnswer.NOT_YET,
            ConfirmationAnswer.CHANGE_STATUS);

        StatusConfirmation noDocuments = StatusConfirmationRule.find(situation(ApplicationStatus.SELECTED,
            ApplicationFlow.STANDARD_NO_DOC_TARGET, null, false, List.of(WINNER_PASSED, CONTRACT_PASSED)), TODAY)
            .orElseThrow();
        assertThat(noDocuments.key()).isEqualTo(StatusConfirmationKey.WINNER_CONTRACT_CHECK);
    }

    @Test
    void winnerAndReserveAreAskedAboutTheContract() {
        assertThat(find(ApplicationStatus.SELECTED, ApplicationFlow.STANDARD, false).orElseThrow().key())
            .isEqualTo(StatusConfirmationKey.WINNER_CONTRACT_CHECK);
        StatusConfirmation reserve = find(ApplicationStatus.RESERVE, ApplicationFlow.STANDARD, false).orElseThrow();
        assertThat(reserve.key()).isEqualTo(StatusConfirmationKey.RESERVE_CONTRACT_CHECK);
        assertThat(reserve.key().value()).isEqualTo("RESERVE:CONTRACT");
    }

    @Test
    void unknownHousingSelectedAndContractedAreNeverAsked() {
        for (ApplicationStatus status : List.of(ApplicationStatus.UNKNOWN, ApplicationStatus.HOUSING_SELECTED,
            ApplicationStatus.CONTRACTED)) {
            assertThat(find(status, ApplicationFlow.STANDARD, false)).isEmpty();
            assertThat(find(status, ApplicationFlow.HOUSING_SEARCH, false)).isEmpty();
        }
    }

    @Test
    void onlyFixedPassedDatesCountAndTodayIsNotPassed() {
        assertThat(findWith(ApplicationStatus.SUBMITTED, List.of(day("DOC_TARGET_ANNOUNCE", null, "2026-11-08"))))
            .isEmpty();
        assertThat(findWith(ApplicationStatus.SUBMITTED, List.of(new ScheduleEntry("DOC_TARGET_ANNOUNCE", null, "TBD",
            null, null, null, null, "추후 공지")))).isEmpty();
        assertThat(findWith(ApplicationStatus.SUBMITTED, List.of(new ScheduleEntry("DOC_TARGET_ANNOUNCE", null,
            "INDIVIDUAL_NOTICE", null, null, null, null, "개별 안내")))).isEmpty();
    }

    @Test
    void everyApplicableEntryOfTheEventMustBePassedAndTheLatestIsShown() {
        assertThat(findWith(ApplicationStatus.SUBMITTED, List.of(DOC_TARGET_PASSED,
            day("DOC_TARGET_ANNOUNCE", null, "2026-11-20")))).isEmpty();
        assertThat(findWith(ApplicationStatus.SUBMITTED, List.of(DOC_TARGET_PASSED,
            new ScheduleEntry("DOC_TARGET_ANNOUNCE", null, "TBD", null, null, null, null, "추가 발표")))).isEmpty();

        StatusConfirmation latest = findWith(ApplicationStatus.SUBMITTED, List.of(DOC_TARGET_PASSED,
            day("DOC_TARGET_ANNOUNCE", null, "2026-11-03"))).orElseThrow();
        assertThat(latest.schedule().date()).isEqualTo(LocalDate.of(2026, 11, 3));
    }

    @Test
    void trackScheduleCountsOnlyForTheRecordedTrack() {
        var trackOnly = List.of(day("DOC_TARGET_ANNOUNCE", "AT-mine", "2026-11-01"));
        assertThat(StatusConfirmationRule.find(situation(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD,
            "AT-mine", false, trackOnly), TODAY)).isPresent();
        assertThat(StatusConfirmationRule.find(situation(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD,
            "AT-other", false, trackOnly), TODAY)).isEmpty();
        assertThat(StatusConfirmationRule.find(situation(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD,
            null, false, trackOnly), TODAY)).isEmpty();

        var otherTrackStillOpen = List.of(DOC_TARGET_PASSED, day("DOC_TARGET_ANNOUNCE", "AT-other", "2026-11-30"));
        assertThat(StatusConfirmationRule.find(situation(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD,
            "AT-mine", false, otherTrackStillOpen), TODAY)).isPresent();
    }

    @Test
    void keysAreParsedOnlyFromTheConfirmationTable() {
        assertThat(StatusConfirmationKey.parse("DOCUMENT_TARGET:DOC_SUBMIT"))
            .isEqualTo(StatusConfirmationKey.DOC_SUBMIT_CHECK);
        for (String unknown : List.of("SUBMITTED:CONTRACT", "CONTRACTED:CONTRACT", "SUBMITTED", "", "x:y")) {
            assertThatThrownBy(() -> StatusConfirmationKey.parse(unknown))
                .isInstanceOf(InvalidApplicationRecordException.class);
        }
    }

    @Test
    void answersSayHowToSaveWithoutTheRuleSavingAnything() {
        assertThat(ConfirmationAnswer.NOT_SELECTED.save()).isEqualTo(ConfirmationAnswer.Save.STATUS);
        assertThat(ConfirmationAnswer.NOT_SELECTED.status()).isEqualTo("CLOSED");
        assertThat(ConfirmationAnswer.NOT_SELECTED.terminationReason()).isEqualTo(TerminationReason.NOT_SELECTED);
        assertThat(ConfirmationAnswer.SUBMITTED_DOCUMENTS.save()).isEqualTo(ConfirmationAnswer.Save.SUBMISSION);
        assertThat(ConfirmationAnswer.SUBMITTED_DOCUMENTS.stage()).isEqualTo(SubmissionStage.REVIEW);
        assertThat(ConfirmationAnswer.NOT_SUBMITTED.save()).isEqualTo(ConfirmationAnswer.Save.STATUS_SHEET);
        assertThat(ConfirmationAnswer.CHANGE_STATUS.save()).isEqualTo(ConfirmationAnswer.Save.STATUS_SHEET);
        assertThat(ConfirmationAnswer.NOT_YET.save()).isEqualTo(ConfirmationAnswer.Save.NONE);
        assertThat(ConfirmationAnswer.NOT_YET.status()).isNull();
    }

    private static Optional<StatusConfirmation> find(ApplicationStatus status, @Nullable ApplicationFlow flow,
        boolean reviewSubmitted) {
        return StatusConfirmationRule.find(situation(status, flow, null, reviewSubmitted, ALL_PASSED), TODAY);
    }

    private static Optional<StatusConfirmation> findWith(ApplicationStatus status, List<ScheduleEntry> schedule) {
        return StatusConfirmationRule.find(situation(status, ApplicationFlow.STANDARD, null, false, schedule), TODAY);
    }

    private static Situation situation(ApplicationStatus status, @Nullable ApplicationFlow flow,
        @Nullable String trackId, boolean reviewSubmitted, List<ScheduleEntry> schedule) {
        return new Situation(status, flow, trackId, reviewSubmitted, schedule);
    }

    private static ScheduleEntry day(String event, @Nullable String trackId, String date) {
        return new ScheduleEntry(event, trackId, "FIXED", LocalDate.parse(date), null, null, null, event);
    }
}
