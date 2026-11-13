package com.oinkoink.domain.housingapplication.applicationrecord.presentation.confirmation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.LinkedNoticeService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.ConfirmationPreferenceQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.StatusConfirmationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.HousingApplicationStatusService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.dto.request.StatusChangeServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.dto.request.StatusChangeServiceRequest.TargetStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.SubmissionStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.ConfirmationHide;
import com.oinkoink.domain.housingapplication.applicationrecord.infrastructure.ConfirmationPreferenceDao;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 상태 확인 건(B18)·숨김(B19)을 실제 DB로 본다(-313). 기록은 application-fixture.sql의 990001 회원 것이다.
 * 990101 N-M08(서류 먼저) 서류제출 대상·REVIEW 제출함·당첨 발표 12.14, 990102 N-SH428(당첨 먼저) 신청 완료·당첨 발표
 * 27.1.29·당첨자 서류 27.2.1~2.3·계약 27.2.10~2.16, 990103 물색형 상태 모름, 990104 직접 입력, 990105 종료, 990201 남의 기록.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql"})
class StatusConfirmationIntegrationTest {
    private static final long MEMBER = 990001;

    @Autowired
    private ApplicationRecordQueryRepository cards;

    @Autowired
    private LinkedNoticeService linkedNoticeService;

    @Autowired
    private DocumentSubmissionQueryRepository submissions;

    @Autowired
    private ConfirmationPreferenceQueryRepository preferences;

    @Autowired
    private ConfirmationPreferenceDao preferenceWriter;

    @Autowired
    private HousingApplicationStatusService statuses;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private MockMvc mvc;

    @Test
    void passedResultDatesAreAskedInDateOrderWithoutChangingAnyStatus() {
        assertThat(service("2026-11-08").findConfirmations(MEMBER).items()).isEmpty();

        StatusConfirmationResponse response = service("2027-02-01").findConfirmations(MEMBER);
        assertThat(response.items()).extracting(Item::applicationId).containsExactly("990101", "990102");
        Item reviewed = response.items().getFirst();
        assertThat(reviewed.confirmationKey()).isEqualTo("DOCUMENT_TARGET:WINNER_ANNOUNCE");
        assertThat(reviewed.statusFlow()).isEqualTo("STANDARD");
        assertThat(reviewed.schedule().date()).isEqualTo(LocalDate.of(2026, 12, 14));
        Item winnerFirst = response.items().get(1);
        assertThat(winnerFirst.confirmationKey()).isEqualTo("SUBMITTED:WINNER_ANNOUNCE");
        assertThat(winnerFirst.statusFlow()).isEqualTo("STANDARD_NO_DOC_TARGET");
        assertThat(winnerFirst.noticeId()).isEqualTo("N-SH428");
        assertThat(winnerFirst.options()).extracting(StatusConfirmationResponse.Option::answer)
            .containsExactly("SELECTED", "RESERVE", "NOT_SELECTED", "NOT_YET");

        assertThat(statusOf(990101)).isEqualTo("DOCUMENT_TARGET");
        assertThat(statusOf(990102)).isEqualTo("SUBMITTED");
    }

    @Test
    void todayHideLastsOnlyThatKstDayAndPermanentHideOnlyThatKey() {
        service("2026-12-15").hideConfirmation(MEMBER, "990101", "DOCUMENT_TARGET:WINNER_ANNOUNCE",
            ConfirmationHide.TODAY);
        assertThat(keys(service("2026-12-15"))).doesNotContain("990101/DOCUMENT_TARGET:WINNER_ANNOUNCE");
        assertThat(keys(service("2026-12-16"))).contains("990101/DOCUMENT_TARGET:WINNER_ANNOUNCE");

        service("2027-02-01").hideConfirmation(MEMBER, "990102", "SUBMITTED:WINNER_ANNOUNCE",
            ConfirmationHide.PERMANENT);
        assertThat(keys(service("2027-02-01"))).doesNotContain("990102/SUBMITTED:WINNER_ANNOUNCE");
        assertThat(keys(service("2027-03-01"))).doesNotContain("990102/SUBMITTED:WINNER_ANNOUNCE");

        // 다음 단계의 확인 건은 다른 키라 보인다
        statuses.changeStatus(MEMBER, "990102", new StatusChangeServiceRequest(TargetStatus.SELECTED, null));
        assertThat(keys(service("2027-02-20"))).contains("990102/SELECTED:DOC_SUBMIT");
    }

    @Test
    void answersSavedWithB4AndB5ResolveTheConfirmationAtTheNextRead() {
        statuses.changeStatus(MEMBER, "990102", new StatusChangeServiceRequest(TargetStatus.SELECTED, null));
        assertThat(keys(service("2027-02-20"))).contains("990102/SELECTED:DOC_SUBMIT");

        statuses.recordSubmission(MEMBER, "990102", SubmissionStage.REVIEW);
        assertThat(keys(service("2027-02-20"))).contains("990102/SELECTED:CONTRACT")
            .doesNotContain("990102/SELECTED:DOC_SUBMIT");

        statuses.cancelSubmission(MEMBER, "990102", SubmissionStage.REVIEW);
        assertThat(keys(service("2027-02-20"))).contains("990102/SELECTED:DOC_SUBMIT");

        statuses.changeStatus(MEMBER, "990102", new StatusChangeServiceRequest(TargetStatus.CONTRACTED, null));
        assertThat(keys(service("2027-02-20"))).noneMatch(key -> key.startsWith("990102/"));
    }

    @Test
    void correctionThatPostponesTheDateDropsTheOldReminder() {
        assertThat(keys(service("2026-12-20"))).contains("990101/DOCUMENT_TARGET:WINNER_ANNOUNCE");
        postponeM08WinnerAnnouncementTo("2027-01-10");

        assertThat(keys(service("2026-12-20"))).doesNotContain("990101/DOCUMENT_TARGET:WINNER_ANNOUNCE");
        Item afterNewDate = service("2027-01-11").findConfirmations(MEMBER).items().stream()
            .filter(item -> item.applicationId().equals("990101")).findFirst().orElseThrow();
        assertThat(afterNewDate.schedule().date()).isEqualTo(LocalDate.of(2027, 1, 10));
    }

    @Test
    void hiddenStaysAfterCorrectionBecauseTheKeyHasNoDate() {
        service("2026-12-15").hideConfirmation(MEMBER, "990101", "DOCUMENT_TARGET:WINNER_ANNOUNCE",
            ConfirmationHide.PERMANENT);
        postponeM08WinnerAnnouncementTo("2027-01-10");
        assertThat(keys(service("2027-01-11"))).doesNotContain("990101/DOCUMENT_TARGET:WINNER_ANNOUNCE");
    }

    @Test
    void cancelledNoticeManualClosedAndForeignRecordsAreNotAsked() {
        jdbc.sql("update housing.notice_version set post_status = 'CANCELLED' where notice_version_id = 900002")
            .update();
        assertThat(keys(service("2027-02-01"))).containsExactly("990101/DOCUMENT_TARGET:WINNER_ANNOUNCE");

        assertThatThrownBy(() -> service("2027-02-01").hideConfirmation(MEMBER, "990201",
            "SUBMITTED:WINNER_ANNOUNCE", ConfirmationHide.TODAY)).isInstanceOf(ApplicationNotFoundException.class);
        assertThatThrownBy(() -> service("2027-02-01").hideConfirmation(MEMBER, "abc",
            "SUBMITTED:WINNER_ANNOUNCE", ConfirmationHide.TODAY)).isInstanceOf(ApplicationNotFoundException.class);
        assertThatThrownBy(() -> service("2027-02-01").hideConfirmation(MEMBER, "990101",
            "SUBMITTED:CONTRACT", ConfirmationHide.TODAY)).isInstanceOf(InvalidApplicationRecordException.class);
    }

    @Test
    void unauthenticatedRequestsAreRejected() throws Exception {
        mvc.perform(get("/api/me/housing-applications/status-confirmations"))
            .andExpect(status().isUnauthorized());
        mvc.perform(put("/api/me/housing-applications/990101/status-confirmations/hidden")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"confirmationKey\":\"SUBMITTED:DOC_TARGET_ANNOUNCE\",\"hide\":\"TODAY\"}"))
            .andExpect(status().isUnauthorized());
    }

    /** 그날 오전 10시(KST) 기준 서비스. */
    private StatusConfirmationService service(String kstDate) {
        Instant instant = LocalDate.parse(kstDate).atTime(1, 0).toInstant(ZoneOffset.UTC);
        return new StatusConfirmationService(cards, linkedNoticeService, submissions, preferences, preferenceWriter,
            TestClocks.fixedAt(instant));
    }

    private static List<String> keys(StatusConfirmationService service) {
        return service.findConfirmations(MEMBER).items().stream()
            .map(item -> item.applicationId() + "/" + item.confirmationKey())
            .toList();
    }

    private String statusOf(long applicationId) {
        return jdbc.sql("select current_status from housing.housing_application_record "
                + "where housing_application_record_id = :id")
            .param("id", applicationId)
            .query(String.class)
            .single();
    }

    /** N-M08에 당첨 발표만 미룬 규칙 차수 1을 만들어 공개한다(정정). 공개한 차수에는 행을 더할 수 없다. */
    private void postponeM08WinnerAnnouncementTo(String date) {
        jdbc.sql("""
            insert into housing.notice_revision overriding system value
            select copied.*
            from housing.notice_revision r
            cross join lateral jsonb_populate_record(null::housing.notice_revision, to_jsonb(r)
                || '{"notice_revision_id": 990021, "rule_revision": 1, "published_at": null}'::jsonb) copied
            where r.notice_version_id = 900001 and r.rule_revision = 0
            """).update();
        jdbc.sql("""
            insert into housing.notice_schedule overriding system value
            select copied.*
            from housing.notice_schedule s
            cross join lateral jsonb_populate_record(null::housing.notice_schedule, to_jsonb(s)
                || jsonb_build_object('schedule_item_id', s.schedule_item_id + 90000, 'rule_revision', 1)
                || case when s.event = 'WINNER_ANNOUNCE'
                    then jsonb_build_object('date_value', cast(:date as text)) else '{}'::jsonb end) copied
            where s.notice_version_id = 900001 and s.rule_revision = 0
            """).param("date", date).update();
        jdbc.sql("select housing.activate_notice_revision(900001, 1)").query().listOfRows();
    }
}
