package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.LocalDate;

import org.junit.jupiter.api.BeforeEach;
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

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentCheckQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentCheckQueryRepository.Check;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentCheckService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentCheckResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentStageNotCurrentException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.MyMyNotAvailableException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationClosedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStageSubmittedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentTargetKey;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssuedOnWarning;
import com.oinkoink.domain.housingapplication.applicationrecord.infrastructure.DocumentCheckDao;
import com.oinkoink.support.TestcontainersConfiguration;

/** 트리거·제약·부분 유일 인덱스가 걸린 실제 저장 경로를 검사한다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql"})
class DocumentCheckIntegrationTest {
    private static final long OWNER = 990002L;
    private static final long OTHER_MEMBER = 990001L;
    private static final long APPLICATION = 990201L;
    private static final String APPLICATION_ID = "990201";
    /** 공고일 2026-10-02 이후 발급 기준, MyMy 대체 가능 */
    private static final String MYMY_REQUIREMENT = "DR-M08-01";
    /** 같은 기준, MyMy 대체 불가 */
    private static final String PLAIN_REQUIREMENT = "DR-M08-04";
    private static final LocalDate NOTICE_DATE = LocalDate.of(2026, 10, 2);

    @Autowired
    private DocumentCheckService service;

    @Autowired
    private DocumentCheckQueryRepository queries;

    @Autowired
    private DocumentCheckDao repository;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private Clock clock;

    @Autowired
    private MockMvc mvc;

    /** 픽스처의 990201은 「신청함」(신청 단계)이다. 심사 단계 서류를 저장하도록 서류제출 대상으로 둔다. */
    @BeforeEach
    void moveToReviewStage() {
        jdbc.sql("update housing.housing_application_record set current_status = 'DOCUMENT_TARGET'"
            + " where housing_application_record_id = :application").param("application", APPLICATION).update();
    }

    @Test
    void unauthenticatedRequestIsRejected() throws Exception {
        mvc.perform(put("/api/me/housing-applications/990201/document-checks")
            .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void savedCheckCanBeReadAgainAndSavingTwiceKeepsOneRow() {
        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF", DocumentCheckState.PREPARED,
            NOTICE_DATE));
        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF", DocumentCheckState.UNPREPARED,
            null));

        assertThat(queries.findChecks(APPLICATION))
            .extracting(Check::requirementId, Check::stage, Check::targetKey, Check::state, Check::issuedOn,
                Check::needsReconfirmation, Check::ruleRevision)
            .containsExactly(tuple(PLAIN_REQUIREMENT, DocumentStage.REVIEW, new DocumentTargetKey("SELF"),
                DocumentCheckState.UNPREPARED, null, false, 0));
    }

    @Test
    void stageOtherThanTheCurrentOneIsRejected() {
        // 990103의 공고(900003)에는 신청 단계 서류만 있다. 서류제출 대상으로 옮기면 신청 단계는 지난 단계다
        DocumentCheckServiceRequest apply = new DocumentCheckServiceRequest("DR-YJ26-01", DocumentStage.APPLY,
            new DocumentTargetKey("SELF"), DocumentCheckState.PREPARED, null);
        jdbc.sql("update housing.housing_application_record set current_status = 'DOCUMENT_TARGET'"
            + " where housing_application_record_id = 990103").update();

        assertThatThrownBy(() -> service.saveCheck(OTHER_MEMBER, "990103", apply))
            .isInstanceOf(DocumentStageNotCurrentException.class);
        assertThat(queries.findChecks(990103L)).isEmpty();
    }

    @Test
    void eachPersonHasItsOwnCheck() {
        long person = createHouseholdPerson(OWNER);

        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF", DocumentCheckState.PREPARED, null));
        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "PERSON:" + person,
            DocumentCheckState.UNPREPARED, null));

        assertThat(queries.findChecks(APPLICATION)).extracting(Check::state)
            .containsExactly(DocumentCheckState.PREPARED, DocumentCheckState.UNPREPARED);
    }

    @Test
    void spouseHasItsOwnCheckWithoutHouseholdRow() {
        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF", DocumentCheckState.PREPARED, null));
        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SPOUSE", DocumentCheckState.UNPREPARED,
            null));

        assertThat(queries.findChecks(APPLICATION)).extracting(check -> check.targetKey().value())
            .containsExactly("SELF", "SPOUSE");
    }

    @Test
    void myMyIsAllowedOnlyForMarkedDocuments() {
        service.saveCheck(OWNER, APPLICATION_ID, request(MYMY_REQUIREMENT, "SELF",
            DocumentCheckState.REPLACED_BY_MYMY, null));

        assertThatThrownBy(() -> service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF",
            DocumentCheckState.REPLACED_BY_MYMY, null))).isInstanceOf(MyMyNotAvailableException.class);
        assertThat(queries.findChecks(APPLICATION)).extracting(Check::requirementId)
            .containsExactly(MYMY_REQUIREMENT);
    }

    @Test
    void earlyIssueDateIsWarnedAndStillSaved() {
        DocumentCheckResponse early = service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF",
            DocumentCheckState.PREPARED, NOTICE_DATE.minusDays(1)));
        DocumentCheckResponse onTime = service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF",
            DocumentCheckState.PREPARED, NOTICE_DATE));

        assertThat(early.warnings()).containsExactly(IssuedOnWarning.ISSUED_BEFORE_NOTICE_DATE);
        assertThat(onTime.warnings()).isEmpty();
        assertThat(queries.findChecks(APPLICATION)).extracting(Check::issuedOn).containsExactly(NOTICE_DATE);
    }

    @Test
    void applyDateWindowIsCountedFromToday() {
        LocalDate today = LocalDate.now(clock);
        DocumentCheckServiceRequest stale = new DocumentCheckServiceRequest("DR-YJ26-01", DocumentStage.APPLY,
            new DocumentTargetKey("SELF"), DocumentCheckState.PREPARED, today.minusDays(15));
        DocumentCheckServiceRequest fresh = new DocumentCheckServiceRequest("DR-YJ26-01", DocumentStage.APPLY,
            new DocumentTargetKey("SELF"), DocumentCheckState.PREPARED, today.minusDays(14));

        assertThat(service.saveCheck(OTHER_MEMBER, "990103", stale).warnings())
            .containsExactly(IssuedOnWarning.ISSUE_WINDOW_EXCEEDED);
        assertThat(service.saveCheck(OTHER_MEMBER, "990103", fresh).warnings()).isEmpty();
    }

    @Test
    void submittedStageRejectsBothExistingAndNewItems() {
        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF", DocumentCheckState.PREPARED, null));
        submitReviewStage();

        assertThatThrownBy(() -> service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF",
            DocumentCheckState.UNPREPARED, null))).isInstanceOf(DocumentStageSubmittedException.class);
        assertThatThrownBy(() -> service.saveCheck(OWNER, APPLICATION_ID, request(MYMY_REQUIREMENT, "SELF",
            DocumentCheckState.PREPARED, null))).isInstanceOf(DocumentStageSubmittedException.class);
        assertThat(queries.findChecks(APPLICATION)).extracting(Check::state)
            .containsExactly(DocumentCheckState.PREPARED);
    }

    @Test
    void triggerRejectionAfterTheServiceCheckIsTheSameFailure() {
        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF", DocumentCheckState.PREPARED, null));
        submitReviewStage();

        assertThatThrownBy(() -> repository.saveCheck(APPLICATION, 900004L, request(PLAIN_REQUIREMENT, "SELF",
            DocumentCheckState.UNPREPARED, null))).isInstanceOf(DocumentStageSubmittedException.class);
    }

    @Test
    void checkingAgainClearsReconfirmation() {
        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF", DocumentCheckState.UNPREPARED,
            null));
        jdbc.sql("update housing.preparation_item set needs_reconfirmation=true"
            + " where housing_application_record_id=:application").param("application", APPLICATION).update();

        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF", DocumentCheckState.UNPREPARED,
            null));
        assertThat(queries.findChecks(APPLICATION)).extracting(Check::needsReconfirmation).containsExactly(true);

        service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF", DocumentCheckState.PREPARED, null));
        assertThat(queries.findChecks(APPLICATION)).extracting(Check::needsReconfirmation).containsExactly(false);
    }

    @Test
    void otherMembersRecordAndHouseholdPersonAreRejected() {
        long otherPerson = createHouseholdPerson(OTHER_MEMBER);

        assertThatThrownBy(() -> service.saveCheck(OTHER_MEMBER, APPLICATION_ID, request(PLAIN_REQUIREMENT, "SELF",
            DocumentCheckState.PREPARED, null))).isInstanceOf(ApplicationNotFoundException.class);
        assertThatThrownBy(() -> service.saveCheck(OWNER, APPLICATION_ID, request(PLAIN_REQUIREMENT,
            "PERSON:" + otherPerson, DocumentCheckState.PREPARED, null)))
            .isInstanceOf(IllegalArgumentException.class);
        assertThat(queries.findChecks(APPLICATION)).isEmpty();
    }

    @Test
    void nonNumericApplicationIdIsNotFound() {
        assertThatThrownBy(() -> service.saveCheck(OWNER, "abc", request(PLAIN_REQUIREMENT, "SELF",
            DocumentCheckState.PREPARED, null))).isInstanceOf(ApplicationNotFoundException.class);
    }

    @Test
    void closedRecordIsReadOnly() {
        assertThatThrownBy(() -> service.saveCheck(OTHER_MEMBER, "990105", request(PLAIN_REQUIREMENT, "SELF",
            DocumentCheckState.PREPARED, null))).isInstanceOf(ApplicationClosedException.class);
    }

    @Test
    void requirementMustExistInTheCurrentNoticeAtThatStage() {
        assertThatThrownBy(() -> service.saveCheck(OWNER, APPLICATION_ID, request("DR-NONE", "SELF",
            DocumentCheckState.PREPARED, null))).isInstanceOf(DocumentRequirementNotFoundException.class);
        assertThatThrownBy(() -> service.saveCheck(OWNER, APPLICATION_ID, new DocumentCheckServiceRequest(
            PLAIN_REQUIREMENT, DocumentStage.CONTRACT, new DocumentTargetKey("SELF"), DocumentCheckState.PREPARED,
            null))).isInstanceOf(DocumentRequirementNotFoundException.class);
        assertThatThrownBy(() -> service.saveCheck(OTHER_MEMBER, "990104", request(PLAIN_REQUIREMENT, "SELF",
            DocumentCheckState.PREPARED, null))).isInstanceOf(DocumentRequirementNotFoundException.class);
    }

    private static DocumentCheckServiceRequest request(String requirementId, String target, DocumentCheckState state,
        LocalDate issuedOn) {
        return new DocumentCheckServiceRequest(requirementId, DocumentStage.REVIEW, new DocumentTargetKey(target),
            state, issuedOn);
    }

    private long createHouseholdPerson(long member) {
        return jdbc.sql("""
            insert into housing.member_household_person(member_id, person_type, relation, origin)
            values (:member, 'MEMBER', 'PARENT', 'MANUAL') returning person_id
            """).param("member", member).query(Long.class).single();
    }

    private void submitReviewStage() {
        jdbc.sql("insert into housing.document_submission_fact(housing_application_record_id, stage)"
            + " values (:application, 'REVIEW')").param("application", APPLICATION).update();
    }
}
