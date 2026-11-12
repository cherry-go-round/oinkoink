package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Objects;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentCheckService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentListService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentProgressService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.Deadline;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.Group;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.Progress;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDecision;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentTargetKey;
import com.oinkoink.support.TestcontainersConfiguration;

/** 서류 목록(B20)의 대상과 저장한 체크(B16)로 진행률을 실제로 세는지 검사한다. 픽스처는 -187의 것을 쓴다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql",
    "/housingapplication/document-list-fixture.sql"})
class DocumentProgressIntegrationTest {
    private static final long OWNER = 990001L;
    private static final long OTHER_MEMBER = 990002L;
    /**
     * 서류제출 대상, 판정 기록 있음(읽지 않는다). 심사 단계 필수 대상 3개(01: 세대원 수만큼, 02·03: 본인)와
     * 해당자 서류 대상 2개(04: 본인, 05: 본인 MyMy)
     */
    private static final String JUDGED = "990301";
    /**
     * 청년 전세임대, 판정 기록 없음 → 신청 단계 서류 5건이 모두 공통·자격 증빙. 수급자 증명서는 수급자 순위를 고르지 않아 해당자
     * 서류라(-680) 필수는 4건
     */
    private static final String NOT_JUDGED = "990302";

    @Autowired
    private DocumentProgressService service;

    @Autowired
    private DocumentListService documents;

    @Autowired
    private DocumentCheckService checks;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private MockMvc mvc;

    @Test
    void unauthenticatedRequestIsRejected() throws Exception {
        mvc.perform(get("/api/me/housing-applications/990301/document-progress"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void countsRequiredTargetsOfTheCurrentStageBySource() {
        DocumentProgressResponse response = service.getProgress(OWNER, JUDGED);

        assertThat(response.progress()).isEqualTo(Progress.READY);
        assertThat(response.stage()).isEqualTo(DocumentStage.REVIEW);
        assertThat(response.basis().status()).isEqualTo("DOCUMENT_TARGET");
        assertThat(response.prepared()).isZero();
        assertThat(response.total()).isEqualTo(3);
        assertThat(response.conditionalCount()).isEqualTo(2);
        assertThat(response.groups()).extracting(Group::acquireType, Group::prepared, Group::total)
            .containsExactly(tuple("POST_FORM", 0, 1), tuple("EXTERNAL_ISSUE", 0, 2));
    }

    @Test
    void totalMatchesTheRequiredTargetsOfTheDocumentList() {
        DocumentListResponse list = documents.findDocuments(OWNER, JUDGED, null);
        long targets = list.groups().stream()
            .flatMap(group -> group.documents().stream())
            .filter(document -> document.decision() == DocumentDecision.REQUIRED)
            .mapToLong(document -> document.targets().size())
            .sum();

        assertThat(service.getProgress(OWNER, JUDGED).total()).isEqualTo(targets);
    }

    @Test
    void savedChecksAreCountedOnceAndCheckedConditionalDocumentsAreAdded() {
        save("DR-M08-01", "HOUSEHOLD", DocumentCheckState.PREPARED);
        save("DR-M08-01", "HOUSEHOLD", DocumentCheckState.PREPARED);
        save("DR-M08-04", "SELF", DocumentCheckState.UNPREPARED);
        save("DR-M08-05", "SELF", DocumentCheckState.REPLACED_BY_MYMY);

        DocumentProgressResponse response = service.getProgress(OWNER, JUDGED);

        // 필수 3 + 체크한 해당자 서류 05. 준비 전으로 되돌린 04는 세지 않는다
        assertThat(response.prepared()).isEqualTo(2);
        assertThat(response.total()).isEqualTo(4);
        assertThat(response.groups()).extracting(Group::acquireType, Group::prepared, Group::total)
            .containsExactly(tuple("POST_FORM", 0, 1), tuple("EXTERNAL_ISSUE", 1, 2), tuple("MYMY", 1, 1));
    }

    @Test
    void deadlineIsTheDocumentSubmitEndOfTheNotice() {
        Deadline deadline = requireDeadline(service.getProgress(OWNER, JUDGED));

        assertThat(deadline.event()).isEqualTo("DOC_SUBMIT");
        assertThat(deadline.point()).isEqualTo("END");
        assertThat(deadline.date()).isEqualTo(LocalDate.of(2026, 10, 28));
        assertThat(deadline.time()).isEqualTo(LocalTime.of(16, 0));
    }

    @Test
    void movingToTheNextStageCountsOnlyTheNewStage() {
        save("DR-M08-01", "HOUSEHOLD", DocumentCheckState.PREPARED);
        jdbc.sql("update housing.housing_application_record set current_status = 'HOUSING_SELECTED' "
            + "where housing_application_record_id = 990301").update();

        DocumentProgressResponse response = service.getProgress(OWNER, JUDGED);

        assertThat(response.stage()).isEqualTo(DocumentStage.CONTRACT);
        assertThat(response.basis().status()).isEqualTo("HOUSING_SELECTED");
        assertThat(response.prepared()).isZero();
        assertThat(response.total()).isEqualTo(1);
        assertThat(requireDeadline(response).event()).isEqualTo("CONTRACT");
        assertThat(requireDeadline(response).date()).isNull();
    }

    @Test
    void withoutJudgmentEveryRequiredDocumentIsOneSelfTarget() {
        DocumentProgressResponse response = service.getProgress(OWNER, NOT_JUDGED);

        assertThat(response.stage()).isEqualTo(DocumentStage.APPLY);
        assertThat(response.total()).isEqualTo(4);
        assertThat(response.conditionalCount()).isEqualTo(1);
        assertThat(requireDeadline(response).event()).isEqualTo("APPLY");
    }

    @Test
    void zeroCasesAreToldApartByProgress() {
        DocumentProgressResponse manual = service.getProgress(OWNER, "990104");
        DocumentProgressResponse trackMissing = service.getProgress(OWNER, "990103");

        assertThat(manual.progress()).isEqualTo(Progress.DOCUMENT_INFO_MISSING);
        assertThat(manual.total()).isZero();
        assertThat(manual.groups()).isEmpty();
        assertThat(manual.deadline()).isNull();
        assertThat(manual.basis().statusFlow()).isNull();
        assertThat(trackMissing.progress()).isEqualTo(Progress.NO_TARGETS);
        assertThat(trackMissing.trackNeeded()).isTrue();
        assertThat(trackMissing.total()).isZero();
    }

    /** 입주 후 단계는 해당자 서류(DR-M08-20) 1건뿐이라 셀 대상이 0이어도 서류가 있다(-649). */
    @Test
    void stageWithOnlyConditionalDocumentsIsReadyWithZeroTotal() {
        jdbc.sql("update housing.housing_application_record set current_status = 'CONTRACTED' "
            + "where housing_application_record_id = 990301").update();

        DocumentProgressResponse response = service.getProgress(OWNER, JUDGED);

        assertThat(response.stage()).isEqualTo(DocumentStage.AFTER_HOUSING);
        assertThat(response.progress()).isEqualTo(Progress.READY);
        assertThat(response.total()).isZero();
        assertThat(response.conditionalCount()).isEqualTo(1);
    }

    @Test
    void otherMembersRecordIsNotFound() {
        assertThatThrownBy(() -> service.getProgress(OTHER_MEMBER, JUDGED))
            .isInstanceOf(ApplicationNotFoundException.class);
        assertThatThrownBy(() -> service.getProgress(OWNER, "abc"))
            .isInstanceOf(ApplicationNotFoundException.class);
    }

    private void save(String requirementId, String targetKey, DocumentCheckState state) {
        checks.saveCheck(OWNER, JUDGED, new DocumentCheckServiceRequest(requirementId, DocumentStage.REVIEW,
            new DocumentTargetKey(targetKey), state, null));
    }

    private static Deadline requireDeadline(DocumentProgressResponse response) {
        Deadline deadline = response.deadline();
        assertThat(deadline).isNotNull();
        return Objects.requireNonNull(deadline);
    }
}
