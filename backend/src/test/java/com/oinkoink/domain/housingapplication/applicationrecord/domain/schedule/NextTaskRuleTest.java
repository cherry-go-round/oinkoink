package com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule.NextTasks;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule.NoticeTask;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule.PlannedTask;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule.Situation;

/** 명세 B17 「상태별 할 일」 표의 행마다 안내·기한·지금 할 일을 확인한다. */
class NextTaskRuleTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 4);

    private static final ScheduleEntry DOC_TARGET = day("DOC_TARGET_ANNOUNCE", null, "2026-11-10");
    private static final ScheduleEntry DOC_SUBMIT = new ScheduleEntry("DOC_SUBMIT", null, "FIXED",
        LocalDate.of(2026, 11, 12), LocalTime.of(10, 0), LocalDate.of(2026, 11, 13), LocalTime.of(17, 0), "서류제출");
    private static final ScheduleEntry WINNER = day("WINNER_ANNOUNCE", null, "2026-11-30");
    private static final ScheduleEntry CONTRACT = new ScheduleEntry("CONTRACT", null, "INDIVIDUAL_NOTICE", null,
        null, null, null, "계약체결 개별 안내");
    private static final List<ScheduleEntry> STANDARD_SCHEDULE = List.of(DOC_TARGET, DOC_SUBMIT, WINNER, CONTRACT);

    private static final NoticeTask SUBMIT_TASK = passed("NA-doc", "DOC_SUBMIT", null, DOC_SUBMIT);
    private static final NoticeTask SELECT_TASK = passed("NA-select", "HOUSE_SELECT", null, null);
    private static final NoticeTask CONTRACT_TASK = passed("NA-contract", "CONTRACT_NOTICE", null, CONTRACT);
    private static final NoticeTask SEARCH_TASK = passed("NA-search", "HOUSE_SEARCH", null, null);
    private static final NoticeTask RIGHTS_TASK = passed("NA-rights", "RIGHTS_ANALYSIS_REQUEST", null, null);
    private static final NoticeTask OTHER_TASK = passed("NA-other", "OTHER", null, null);
    private static final List<NoticeTask> ALL_TASKS = List.of(SUBMIT_TASK, SELECT_TASK, CONTRACT_TASK, SEARCH_TASK,
        RIGHTS_TASK, OTHER_TASK);

    @Test
    void submittedWaitsForDocumentTargetOnlyWhenTheNoticeHasThatStep() {
        NextTasks standard = decide(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD, false);
        assertThat(standard.guide()).isEqualTo(NextTaskGuide.WAIT_DOC_TARGET_ANNOUNCE);
        assertThat(standard.due()).isNotNull();
        assertThat(standard.due().event()).isEqualTo("DOC_TARGET_ANNOUNCE");
        assertThat(standard.tasks()).noneMatch(PlannedTask::current);

        assertThat(decide(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD_NO_DOC_TARGET, false).guide())
            .isEqualTo(NextTaskGuide.WAIT_RESULT_ANNOUNCE);
        assertThat(decide(ApplicationStatus.SUBMITTED, ApplicationFlow.HOUSING_SEARCH, false).guide())
            .isEqualTo(NextTaskGuide.WAIT_RESULT_ANNOUNCE);
        assertThat(decide(ApplicationStatus.SUBMITTED, null, false).guide())
            .isEqualTo(NextTaskGuide.WAIT_RESULT_ANNOUNCE);
    }

    @Test
    void documentTargetSubmitsDocumentsUntilReviewIsRecorded() {
        NextTasks before = decide(ApplicationStatus.DOCUMENT_TARGET, ApplicationFlow.STANDARD, false);
        assertThat(before.guide()).isEqualTo(NextTaskGuide.SUBMIT_DOCUMENTS);
        assertThat(before.due()).isNotNull();
        assertThat(before.due().event()).isEqualTo("DOC_SUBMIT");
        assertThat(before.due().point()).isEqualTo("END");
        assertThat(before.due().date()).isEqualTo(LocalDate.of(2026, 11, 13));
        PlannedTask first = before.tasks().getFirst();
        assertThat(first.actionId()).isEqualTo("NA-doc");
        assertThat(first.current()).isTrue();
        assertThat(first.documentStage()).isEqualTo(DocumentStage.REVIEW);
        assertThat(first.completed()).isFalse();
        assertThat(first.due()).isNotNull();
        assertThat(first.due().date()).isEqualTo(LocalDate.of(2026, 11, 13));
        assertThat(first.due().time()).isEqualTo(LocalTime.of(17, 0));

        NextTasks after = decide(ApplicationStatus.DOCUMENT_TARGET, ApplicationFlow.STANDARD, true);
        assertThat(after.guide()).isEqualTo(NextTaskGuide.WAIT_RESULT_ANNOUNCE);
        assertThat(after.due()).isNotNull();
        assertThat(after.due().event()).isEqualTo("WINNER_ANNOUNCE");
        assertThat(after.tasks()).noneMatch(PlannedTask::current);
        assertThat(task(after, "NA-doc").completed()).isTrue();
    }

    @Test
    void winnerFirstNoticeAsksForDocumentsAfterWinningAndChecksWithReviewRecord() {
        var schedule = List.of(day("WINNER_ANNOUNCE", null, "2026-11-05"), DOC_SUBMIT, CONTRACT);
        NextTasks before = NextTaskRule.decide(situation(ApplicationStatus.SELECTED,
            ApplicationFlow.STANDARD_NO_DOC_TARGET, null, false, schedule, ALL_TASKS), TODAY);
        assertThat(before.guide()).isEqualTo(NextTaskGuide.SUBMIT_DOCUMENTS);
        assertThat(before.due()).isNotNull();
        assertThat(before.due().event()).isEqualTo("DOC_SUBMIT");
        assertThat(currentIds(before)).containsExactly("NA-doc");

        NextTasks after = NextTaskRule.decide(situation(ApplicationStatus.SELECTED,
            ApplicationFlow.STANDARD_NO_DOC_TARGET, null, true, schedule, ALL_TASKS), TODAY);
        assertThat(after.guide()).isEqualTo(NextTaskGuide.SELECT_HOUSE_AND_CONTRACT);
        assertThat(after.due()).isNotNull();
        assertThat(after.due().event()).isEqualTo("CONTRACT");
        assertThat(currentIds(after)).containsExactly("NA-select", "NA-contract");
        assertThat(task(after, "NA-doc").completed()).isTrue();
    }

    @Test
    void winnerFirstNoticeWithoutDocumentsGoesStraightToHouseSelection() {
        NextTasks next = NextTaskRule.decide(situation(ApplicationStatus.SELECTED,
            ApplicationFlow.STANDARD_NO_DOC_TARGET, null, false, List.of(WINNER, CONTRACT),
            List.of(SELECT_TASK, CONTRACT_TASK)), TODAY);
        assertThat(next.guide()).isEqualTo(NextTaskGuide.SELECT_HOUSE_AND_CONTRACT);
    }

    @Test
    void selectedReserveAndHousingSelectedPutTheirNoticeActionsFirst() {
        NextTasks selected = decide(ApplicationStatus.SELECTED, ApplicationFlow.STANDARD, false);
        assertThat(selected.guide()).isEqualTo(NextTaskGuide.SELECT_HOUSE_AND_CONTRACT);
        assertThat(currentIds(selected)).containsExactly("NA-select", "NA-contract");
        assertThat(selected.tasks()).extracting(PlannedTask::actionId)
            .containsExactly("NA-select", "NA-contract", "NA-doc", "NA-search", "NA-rights", "NA-other");

        NextTasks reserve = decide(ApplicationStatus.RESERVE, ApplicationFlow.STANDARD, false);
        assertThat(reserve.guide()).isEqualTo(NextTaskGuide.WAIT_RESERVE_TURN);
        assertThat(currentIds(reserve)).containsExactly("NA-select", "NA-contract");

        NextTasks searching = decide(ApplicationStatus.HOUSING_SELECTED, ApplicationFlow.HOUSING_SEARCH, false);
        assertThat(searching.guide()).isEqualTo(NextTaskGuide.SEARCH_HOUSE);
        assertThat(currentIds(searching)).containsExactly("NA-contract", "NA-search", "NA-rights");
        assertThat(task(searching, "NA-search").completed()).isNull();
        assertThat(task(searching, "NA-search").documentStage()).isNull();
    }

    @Test
    void contractedUnknownAndClosedHaveNoCurrentNoticeAction() {
        NextTasks contracted = decide(ApplicationStatus.CONTRACTED, ApplicationFlow.STANDARD, false);
        assertThat(contracted.guide()).isEqualTo(NextTaskGuide.CONTRACTED);
        assertThat(contracted.due()).isNull();
        assertThat(contracted.tasks()).noneMatch(PlannedTask::current);

        NextTasks unknown = decide(ApplicationStatus.UNKNOWN, ApplicationFlow.STANDARD, false);
        assertThat(unknown.guide()).isEqualTo(NextTaskGuide.REGISTER_STATUS);
        assertThat(unknown.tasks()).noneMatch(PlannedTask::current);

        NextTasks closed = NextTaskRule.decide(new Situation(ApplicationStatus.SELECTED, true,
            ApplicationFlow.STANDARD, null, false, STANDARD_SCHEDULE, ALL_TASKS), TODAY);
        assertThat(closed.guide()).isEqualTo(NextTaskGuide.CLOSED);
        assertThat(closed.due()).isNull();
        assertThat(closed.tasks()).isEmpty();
    }

    @Test
    void unresolvedActionKeepsOnlyItsTitleAndActionsWithoutEvidenceOrForWaitingListAreDropped() {
        NoticeTask unresolved = new NoticeTask("NA-unresolved", "HOUSE_SELECT", null, "동호 선택", "현장 추첨", CONTRACT,
            "UNRESOLVED", List.of("REF_UNRESOLVED"));
        NoticeTask noEvidence = new NoticeTask("NA-no-evidence", "CONTRACT_NOTICE", null, "계약", null, null,
            "UNRESOLVED", List.of("NO_EVIDENCE"));
        NoticeTask waiting = passed("NA-waiting", "MOVE_IN_WAIT_NOTICE", null, null);
        NextTasks next = NextTaskRule.decide(situation(ApplicationStatus.SELECTED, ApplicationFlow.STANDARD, null,
            false, STANDARD_SCHEDULE, List.of(unresolved, noEvidence, waiting, OTHER_TASK)), TODAY);

        assertThat(next.tasks()).extracting(PlannedTask::actionId).containsExactly("NA-unresolved", "NA-other");
        PlannedTask shown = next.tasks().getFirst();
        assertThat(shown.verified()).isFalse();
        assertThat(shown.due()).isNull();
        assertThat(shown.methodText()).isNull();
        assertThat(shown.title()).isEqualTo("동호 선택");
        assertThat(task(next, "NA-other").current()).isFalse();
    }

    @Test
    void undatedDeadlineIsShownWithoutMakingADate() {
        NextTasks next = decide(ApplicationStatus.SELECTED, ApplicationFlow.STANDARD, false);
        var due = task(next, "NA-contract").due();
        assertThat(due).isNotNull();
        assertThat(due.dateStatus()).isEqualTo("INDIVIDUAL_NOTICE");
        assertThat(due.date()).isNull();
        assertThat(due.time()).isNull();
        assertThat(task(next, "NA-select").due()).isNull();
    }

    @Test
    void trackSpecificActionsFollowTheRecordedTrackAndAskForATrackWhenMissing() {
        NoticeTask mine = passed("NA-mine", "OTHER", "AT-mine", null);
        NoticeTask other = passed("NA-theirs", "OTHER", "AT-other", null);
        var tasks = List.of(OTHER_TASK, mine, other);

        NextTasks recorded = NextTaskRule.decide(situation(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD,
            "AT-mine", false, STANDARD_SCHEDULE, tasks), TODAY);
        assertThat(recorded.tasks()).extracting(PlannedTask::actionId).containsExactly("NA-other", "NA-mine");
        assertThat(recorded.trackNeeded()).isFalse();

        NextTasks missing = NextTaskRule.decide(situation(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD,
            null, false, STANDARD_SCHEDULE, tasks), TODAY);
        assertThat(missing.tasks()).extracting(PlannedTask::actionId).containsExactly("NA-other");
        assertThat(missing.trackNeeded()).isTrue();

        var trackSchedule = List.of(DOC_TARGET, day("WINNER_ANNOUNCE", "AT-mine", "2026-11-30"));
        assertThat(NextTaskRule.decide(situation(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD, null, false,
            trackSchedule, List.of(OTHER_TASK)), TODAY).trackNeeded()).isTrue();
        assertThat(NextTaskRule.decide(situation(ApplicationStatus.SUBMITTED, ApplicationFlow.STANDARD, null, false,
            STANDARD_SCHEDULE, List.of(OTHER_TASK)), TODAY).trackNeeded()).isFalse();
    }

    @Test
    void manualRecordHasNoNoticeTasksOrDue() {
        NextTasks next = NextTaskRule.decide(situation(ApplicationStatus.DOCUMENT_TARGET, null, null, false,
            List.of(), List.of()), TODAY);
        assertThat(next.guide()).isEqualTo(NextTaskGuide.SUBMIT_DOCUMENTS);
        assertThat(next.due()).isNull();
        assertThat(next.tasks()).isEmpty();
        assertThat(next.trackNeeded()).isFalse();
    }

    private static NextTasks decide(ApplicationStatus status, @Nullable ApplicationFlow flow,
        boolean reviewSubmitted) {
        return NextTaskRule.decide(situation(status, flow, null, reviewSubmitted, STANDARD_SCHEDULE, ALL_TASKS),
            TODAY);
    }

    private static Situation situation(ApplicationStatus status, @Nullable ApplicationFlow flow,
        @Nullable String trackId, boolean reviewSubmitted, List<ScheduleEntry> schedule, List<NoticeTask> tasks) {
        return new Situation(status, false, flow, trackId, reviewSubmitted, schedule, tasks);
    }

    private static List<String> currentIds(NextTasks next) {
        return next.tasks().stream().filter(PlannedTask::current).map(PlannedTask::actionId).toList();
    }

    private static PlannedTask task(NextTasks next, String actionId) {
        return next.tasks().stream().filter(task -> task.actionId().equals(actionId)).findFirst().orElseThrow();
    }

    private static NoticeTask passed(String id, String kind, @Nullable String trackId,
        @Nullable ScheduleEntry deadline) {
        return new NoticeTask(id, kind, trackId, id + " 제목", id + " 방법", deadline, "PASSED", List.of());
    }

    private static ScheduleEntry day(String event, @Nullable String trackId, String date) {
        return new ScheduleEntry(event, trackId, "FIXED", LocalDate.parse(date), null, null, null, event);
    }
}
