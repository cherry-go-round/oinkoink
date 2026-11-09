package com.oinkoink.domain.preparation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.application.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.housingapplication.application.HousingApplicationStatusService;
import com.oinkoink.domain.housingapplication.application.dto.request.StatusChangeServiceRequest;
import com.oinkoink.domain.housingapplication.application.dto.request.StatusChangeServiceRequest.TargetStatus;
import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.domain.SubmissionStage;
import com.oinkoink.domain.notice.application.NoticeActionQueryRepository;
import com.oinkoink.domain.notice.application.NoticeActionQueryRepository.NoticeAction;
import com.oinkoink.domain.notice.application.NoticeQueryRepository;
import com.oinkoink.domain.preparation.application.CustomTaskService;
import com.oinkoink.domain.preparation.application.NextTaskService;
import com.oinkoink.domain.preparation.application.dto.response.NextTaskResponse;
import com.oinkoink.domain.preparation.application.dto.response.NextTaskResponse.Task;
import com.oinkoink.domain.preparation.domain.CustomTaskInput;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 다음 할 일(B17)을 실제 DB로 확인한다. 공고 행동은 N-M08의 규칙 차수 1에만 있다(next-task-fixture.sql).
 * 기록: 990101 N-M08 서류제출 대상·청년·REVIEW 제출함, 990102 N-SH428 당첨 먼저·신청 완료, 990104 직접 입력·계약 완료,
 * 990105 N-M08 종료(미선정), 990201 남의 기록.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({
    "/notice/sample-notices.sql",
    "/housingapplication/application-fixture.sql",
    "/preparation/next-task-fixture.sql"})
class NextTaskIntegrationTest {
    private static final long MEMBER = 990001;

    @Autowired
    private ApplicationRecordQueryRepository applications;

    @Autowired
    private DocumentSubmissionQueryRepository submissions;

    @Autowired
    private NoticeQueryRepository notices;

    @Autowired
    private NoticeActionQueryRepository noticeActions;

    @Autowired
    private CustomTaskService customTasks;

    @Autowired
    private HousingApplicationStatusService statuses;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private MockMvc mvc;

    @Test
    void readsNoticeActionsOfTheRevisionInNoticeOrderWithContractIds() {
        var actions = noticeActions.findActions(900001, 1);
        assertThat(actions).extracting(NoticeAction::actionId).containsExactly("NA-T-doc-submit",
            "NA-T-house-select", "NA-T-contract", "NA-T-other", "NA-T-no-evidence", "NA-T-move-in", "NA-T-youth",
            "NA-T-other-track");
        NoticeAction submit = actions.getFirst();
        assertThat(submit.actionKind()).isEqualTo("DOC_SUBMIT");
        assertThat(submit.deadlineScheduleItemId()).isEqualTo("SI-M08-doc-submit");
        assertThat(submit.methodText()).isEqualTo("LH청약플러스 온라인 제출");
        assertThat(submit.validation().status()).isEqualTo("PASSED");
        assertThat(submit.validation().failureReasons()).isEmpty();
        assertThat(actions.get(1).validation().failureReasons()).containsExactly("REF_UNRESOLVED");
        assertThat(actions.get(6).trackId()).isEqualTo("AT-M08-youth-general");
        assertThat(actions.get(7).trackId()).isEqualTo("AT-T-other");
        assertThat(noticeActions.findActions(900001, 0)).isEmpty();
    }

    @Test
    void submittedReviewMovesTheDueToTheResultAndCancellingItBringsDocumentsBack() {
        var dated = customTasks.createTask(MEMBER, new CustomTaskInput("주민센터 들르기", LocalDate.of(2026, 10, 23),
            null, "등본 2부", 990101L));
        var undated = customTasks.createTask(MEMBER, new CustomTaskInput("통장 사본 찾기", null, null, null, 990101L));
        var done = customTasks.createTask(MEMBER, new CustomTaskInput("신분증 사본", LocalDate.of(2026, 10, 20), null,
            null, 990101L));
        customTasks.setCompleted(MEMBER, Long.parseLong(done.taskId()), true);
        customTasks.createTask(MEMBER, new CustomTaskInput("다른 신청 할 일", LocalDate.of(2026, 10, 22), null, null,
            990102L));
        customTasks.createTask(MEMBER, new CustomTaskInput("연결 안 한 할 일", LocalDate.of(2026, 10, 22), null, null,
            null));

        NextTaskResponse submitted = service("2026-10-21T01:00:00Z").getNextTasks(MEMBER, "990101");
        assertThat(submitted.status()).isEqualTo("DOCUMENT_TARGET");
        assertThat(submitted.statusFlow()).isEqualTo("STANDARD");
        assertThat(submitted.guide()).isEqualTo("WAIT_RESULT_ANNOUNCE");
        assertThat(submitted.due().event()).isEqualTo("WINNER_ANNOUNCE");
        assertThat(submitted.due().date()).isEqualTo(LocalDate.of(2026, 12, 14));
        assertThat(submitted.trackNeeded()).isFalse();
        assertThat(submitted.tasks()).extracting(Task::taskKey).containsExactly(
            "CUSTOM:" + dated.taskId(),
            "CUSTOM:" + undated.taskId(),
            "NOTICE:NA-T-doc-submit",
            "NOTICE:NA-T-house-select",
            "NOTICE:NA-T-contract",
            "NOTICE:NA-T-other",
            "NOTICE:NA-T-youth",
            "CUSTOM:" + done.taskId());
        Task submitTask = task(submitted, "NOTICE:NA-T-doc-submit");
        assertThat(submitTask.completed()).isTrue();
        assertThat(submitTask.current()).isFalse();
        Task unresolved = task(submitted, "NOTICE:NA-T-house-select");
        assertThat(unresolved.verified()).isFalse();
        assertThat(unresolved.due()).isNull();
        assertThat(unresolved.methodText()).isNull();
        Task contract = task(submitted, "NOTICE:NA-T-contract");
        assertThat(contract.due().dateStatus()).isEqualTo("INDIVIDUAL_NOTICE");
        assertThat(contract.due().date()).isNull();
        assertThat(contract.completed()).isNull();
        Task memo = task(submitted, "CUSTOM:" + dated.taskId());
        assertThat(memo.source()).isEqualTo("CUSTOM");
        assertThat(memo.memo()).isEqualTo("등본 2부");

        statuses.cancelSubmission(MEMBER, "990101", SubmissionStage.REVIEW);
        NextTaskResponse toSubmit = service("2026-10-21T01:00:00Z").getNextTasks(MEMBER, "990101");
        assertThat(toSubmit.guide()).isEqualTo("SUBMIT_DOCUMENTS");
        assertThat(toSubmit.due().event()).isEqualTo("DOC_SUBMIT");
        assertThat(toSubmit.due().point()).isEqualTo("END");
        assertThat(toSubmit.due().date()).isEqualTo(LocalDate.of(2026, 10, 28));
        assertThat(toSubmit.due().time()).isEqualTo(LocalTime.of(16, 0));
        Task first = toSubmit.tasks().getFirst();
        assertThat(first.taskKey()).isEqualTo("NOTICE:NA-T-doc-submit");
        assertThat(first.current()).isTrue();
        assertThat(first.completed()).isFalse();
        assertThat(first.documentStage()).isEqualTo("REVIEW");
        assertThat(first.methodText()).isEqualTo("LH청약플러스 온라인 제출");
    }

    @Test
    void winnerFirstNoticeAsksForDocumentsAfterStatusChangeAndUsesReviewRecordAsTheCheck() {
        NextTaskResponse submitted = service("2026-10-21T01:00:00Z").getNextTasks(MEMBER, "990102");
        assertThat(submitted.statusFlow()).isEqualTo("STANDARD_NO_DOC_TARGET");
        assertThat(submitted.guide()).isEqualTo("WAIT_RESULT_ANNOUNCE");
        assertThat(submitted.tasks()).isEmpty();

        statuses.changeStatus(MEMBER, "990102", new StatusChangeServiceRequest(TargetStatus.SELECTED, null));
        NextTaskResponse selected = service("2027-01-30T01:00:00Z").getNextTasks(MEMBER, "990102");
        assertThat(selected.status()).isEqualTo("SELECTED");
        assertThat(selected.guide()).isEqualTo("SUBMIT_DOCUMENTS");
        assertThat(selected.due().event()).isEqualTo("DOC_SUBMIT");
        assertThat(selected.due().date()).isEqualTo(LocalDate.of(2027, 2, 3));

        statuses.recordSubmission(MEMBER, "990102", SubmissionStage.REVIEW);
        NextTaskResponse afterReview = service("2027-01-30T01:00:00Z").getNextTasks(MEMBER, "990102");
        assertThat(afterReview.guide()).isEqualTo("SELECT_HOUSE_AND_CONTRACT");
        assertThat(afterReview.due().event()).isEqualTo("CONTRACT");
        assertThat(afterReview.due().date()).isEqualTo(LocalDate.of(2027, 2, 16));
    }

    @Test
    void trackMissingRecordSeesOnlyCommonActionsAndIsAskedForATrack() {
        jdbcClient.sql("update housing.housing_application_record set apply_track_id = null "
                + "where housing_application_record_id = 990101")
            .update();
        NextTaskResponse next = service("2026-10-21T01:00:00Z").getNextTasks(MEMBER, "990101");
        assertThat(next.trackNeeded()).isTrue();
        assertThat(next.tasks()).extracting(Task::taskKey)
            .doesNotContain("NOTICE:NA-T-youth", "NOTICE:NA-T-other-track")
            .contains("NOTICE:NA-T-other");
    }

    @Test
    void cancelledNoticeKeepsOnlyCustomTasks() {
        var custom = customTasks.createTask(MEMBER, new CustomTaskInput("취소 확인", null, null, null, 990101L));
        jdbcClient.sql("update housing.notice_version set post_status = 'CANCELLED' where notice_version_id = 900001")
            .update();
        NextTaskResponse next = service("2026-10-21T01:00:00Z").getNextTasks(MEMBER, "990101");
        assertThat(next.noticeLinked()).isTrue();
        assertThat(next.due()).isNull();
        assertThat(next.trackNeeded()).isFalse();
        assertThat(next.tasks()).extracting(Task::taskKey).containsExactly("CUSTOM:" + custom.taskId());
    }

    @Test
    void manualClosedAndForeignRecords() {
        NextTaskResponse manual = service("2026-10-21T01:00:00Z").getNextTasks(MEMBER, "990104");
        assertThat(manual.noticeLinked()).isFalse();
        assertThat(manual.statusFlow()).isNull();
        assertThat(manual.guide()).isEqualTo("CONTRACTED");
        assertThat(manual.tasks()).isEmpty();

        NextTaskResponse closed = service("2026-10-21T01:00:00Z").getNextTasks(MEMBER, "990105");
        assertThat(closed.guide()).isEqualTo("CLOSED");
        assertThat(closed.due()).isNull();
        assertThat(closed.tasks()).isEmpty();

        assertThatThrownBy(() -> service("2026-10-21T01:00:00Z").getNextTasks(MEMBER, "990201"))
            .isInstanceOf(ApplicationNotFoundException.class);
        assertThatThrownBy(() -> service("2026-10-21T01:00:00Z").getNextTasks(MEMBER, "abc"))
            .isInstanceOf(ApplicationNotFoundException.class);
    }

    @Test
    void unauthenticatedRequestIsRejected() throws Exception {
        mvc.perform(get("/api/me/housing-applications/990101/next-tasks"))
            .andExpect(status().isUnauthorized());
    }

    private NextTaskService service(String instant) {
        return new NextTaskService(applications, submissions, notices, noticeActions, customTasks,
            TestClocks.fixedAt(Instant.parse(instant)));
    }

    private static Task task(NextTaskResponse response, String taskKey) {
        return response.tasks().stream().filter(task -> task.taskKey().equals(taskKey)).findFirst().orElseThrow();
    }
}
