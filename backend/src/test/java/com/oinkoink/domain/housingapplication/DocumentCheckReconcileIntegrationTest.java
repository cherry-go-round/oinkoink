package com.oinkoink.domain.housingapplication;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import java.sql.Connection;
import java.util.List;

import javax.sql.DataSource;

import org.assertj.core.groups.Tuple;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceUtils;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentCheckService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentListService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentProgressService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.Document;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.Target;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentStageNotCurrentException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.HousingApplicationStatusService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.dto.request.StatusChangeServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.dto.request.StatusChangeServiceRequest.TargetStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentTargetKey;
import com.oinkoink.support.TestcontainersConfiguration;

/** 단계·신청 경로가 바뀌거나 같은 공고를 다시 분석해도 저장한 체크가 의도대로 남는지 검사한다(-378). 픽스처는 -187의 것을 쓴다. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql",
    "/housingapplication/document-list-fixture.sql"})
class DocumentCheckReconcileIntegrationTest {
    private static final long OWNER = 990001L;
    /** 서류제출 대상(심사 단계), 신청 경로 AT-M08-youth-general, 판정 기록 있음 */
    private static final String APPLICATION_ID = "990301";
    private static final long APPLICATION = 990301L;
    private static final String FAMILY = "DR-M08-02";
    private static final String CONSENT = "DR-M08-03";
    private static final String RANK = "DR-M08-04";
    private static final String OTHER_TRACK = "DR-M08-06";
    private static final String CONTRACT_DOCUMENT = "DR-M08-07";
    /** 차수 1의 신청 구분. 청년 일반(AT-M08-youth-general)과 다른 신청 구분(AT-T-other) */
    private static final long YOUTH_TRACK_CATEGORY = 990001L;
    private static final long OTHER_TRACK_CATEGORY = 990902L;

    @Autowired
    private DocumentCheckService checks;

    @Autowired
    private DocumentListService documents;

    @Autowired
    private DocumentProgressService progress;

    @Autowired
    private HousingApplicationStatusService statuses;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private DataSource dataSource;

    @Test
    void onlyTheCurrentStageCanBeChecked() {
        assertThatThrownBy(() -> save(CONTRACT_DOCUMENT, DocumentStage.CONTRACT, DocumentCheckState.PREPARED))
            .isInstanceOf(DocumentStageNotCurrentException.class);
        save(CONSENT, DocumentStage.REVIEW, DocumentCheckState.PREPARED);

        assertThat(countCheckRows()).isEqualTo(1);
    }

    @Test
    void earlierStageChecksStayReadOnlyAfterTheStageMoves() {
        save(CONSENT, DocumentStage.REVIEW, DocumentCheckState.PREPARED);
        long submissions = countSubmissions();

        statuses.changeStatus(OWNER, APPLICATION_ID, new StatusChangeServiceRequest(TargetStatus.SELECTED, null));

        assertThat(documents.findDocuments(OWNER, APPLICATION_ID, null).currentStage())
            .isEqualTo(DocumentStage.CONTRACT);
        assertThat(findTarget(documents.findDocuments(OWNER, APPLICATION_ID, DocumentStage.REVIEW), CONSENT)
            .state()).isEqualTo(DocumentCheckState.PREPARED);
        assertThatThrownBy(() -> save(CONSENT, DocumentStage.REVIEW, DocumentCheckState.UNPREPARED))
            .isInstanceOf(DocumentStageNotCurrentException.class);
        save(CONTRACT_DOCUMENT, DocumentStage.CONTRACT, DocumentCheckState.PREPARED);

        assertThat(findTarget(documents.findDocuments(OWNER, APPLICATION_ID, DocumentStage.REVIEW), CONSENT)
            .state()).isEqualTo(DocumentCheckState.PREPARED);
        assertThat(findStatus()).isEqualTo("SELECTED");
        assertThat(countSubmissions()).isEqualTo(submissions);
    }

    @Test
    void commonChecksSurviveATrackChangeAndNewTrackDocumentsStartUnchecked() {
        save(CONSENT, DocumentStage.REVIEW, DocumentCheckState.PREPARED);
        save(FAMILY, DocumentStage.REVIEW, DocumentCheckState.PREPARED);

        changeTrack(OTHER_TRACK_CATEGORY);
        DocumentListResponse otherTrack = documents.findDocuments(OWNER, APPLICATION_ID, null);

        assertThat(findTarget(otherTrack, CONSENT).state()).isEqualTo(DocumentCheckState.PREPARED);
        assertThat(findTarget(otherTrack, OTHER_TRACK).state()).isEqualTo(DocumentCheckState.UNPREPARED);
        assertThat(documentIds(otherTrack)).doesNotContain(FAMILY);
        assertThat(progress.getProgress(OWNER, APPLICATION_ID).prepared()).isEqualTo(1);

        changeTrack(YOUTH_TRACK_CATEGORY);
        assertThat(findTarget(documents.findDocuments(OWNER, APPLICATION_ID, null), FAMILY).state())
            .isEqualTo(DocumentCheckState.PREPARED);
    }

    @Test
    void reanalysisKeepsEachCheckOnTheSameDocument() {
        save(FAMILY, DocumentStage.REVIEW, DocumentCheckState.PREPARED);
        save("DR-M08-05", DocumentStage.REVIEW, DocumentCheckState.PREPARED);

        reanalyze();
        DocumentListResponse response = documents.findDocuments(OWNER, APPLICATION_ID, null);

        // 가족관계증명서는 이제 DR-M08-04다. 순서가 밀려 DR-M08-02가 된 순위확인서에는 붙지 않는다
        assertThat(findDocument(response, RANK).name()).isEqualTo("가족관계증명서(상세)");
        assertThat(findTarget(response, RANK).state()).isEqualTo(DocumentCheckState.PREPARED);
        assertThat(findTarget(response, FAMILY).state()).isEqualTo(DocumentCheckState.UNPREPARED);
        // 빠진 서류의 체크는 보이지 않고, 새 서류는 미체크다
        assertThat(documentIds(response)).doesNotContain("DR-M08-05");
        assertThat(findTarget(response, "DR-M08-08").state()).isEqualTo(DocumentCheckState.UNPREPARED);
        assertThat(progress.getProgress(OWNER, APPLICATION_ID).prepared()).isEqualTo(1);
    }

    @Test
    void savingAfterReanalysisWinsAndKeepsTheEarlierRow() {
        save(FAMILY, DocumentStage.REVIEW, DocumentCheckState.PREPARED);
        reanalyze();

        save(RANK, DocumentStage.REVIEW, DocumentCheckState.UNPREPARED);

        assertThat(findTarget(documents.findDocuments(OWNER, APPLICATION_ID, null), RANK).state())
            .isEqualTo(DocumentCheckState.UNPREPARED);
        // 가족관계증명서는 차수 2에서 DR-M08-04라 차수 1의 DR-M08-02 행과 자리가 겹치지 않는다
        assertThat(findRows()).containsExactly(tuple(1, "PREPARED", true), tuple(2, "UNPREPARED", true));
    }

    @Test
    void savingAnIdThatNowMeansAnotherDocumentLeavesTheEarlierDocumentAlone() {
        save(FAMILY, DocumentStage.REVIEW, DocumentCheckState.REPLACED_BY_MYMY);
        reanalyze();

        // 차수 2의 DR-M08-02는 순위확인서다. 차수 1의 DR-M08-02(가족관계증명서) 행을 덮어쓰지 않는다
        save(FAMILY, DocumentStage.REVIEW, DocumentCheckState.PREPARED);
        DocumentListResponse response = documents.findDocuments(OWNER, APPLICATION_ID, null);

        assertThat(findDocument(response, FAMILY).name()).isEqualTo("청약통장 순위확인서");
        assertThat(findTarget(response, FAMILY).state()).isEqualTo(DocumentCheckState.PREPARED);
        assertThat(findTarget(response, RANK).state()).isEqualTo(DocumentCheckState.REPLACED_BY_MYMY);
        // 이전 차수의 행은 같은 id 자리를 새 행에 넘기고(is_current=false) 값은 그대로다
        assertThat(findRows()).containsExactly(tuple(1, "REPLACED_BY_MYMY", false), tuple(2, "PREPARED", true));
    }

    @Test
    void ambiguousNaturalKeyIsMatchedOnlyByTheCurrentId() {
        save(CONSENT, DocumentStage.REVIEW, DocumentCheckState.PREPARED);
        reanalyze();

        // DR-M08-03과 DR-M08-09는 natural_key가 같다. 이전 차수의 체크를 어느 쪽에도 붙이지 않는다
        DocumentListResponse response = documents.findDocuments(OWNER, APPLICATION_ID, null);
        assertThat(findTarget(response, CONSENT).state()).isEqualTo(DocumentCheckState.UNPREPARED);
        assertThat(findTarget(response, "DR-M08-09").state()).isEqualTo(DocumentCheckState.UNPREPARED);

        save(CONSENT, DocumentStage.REVIEW, DocumentCheckState.PREPARED);
        response = documents.findDocuments(OWNER, APPLICATION_ID, null);
        assertThat(findTarget(response, CONSENT).state()).isEqualTo(DocumentCheckState.PREPARED);
        assertThat(findTarget(response, "DR-M08-09").state()).isEqualTo(DocumentCheckState.UNPREPARED);
    }

    @Test
    void readingRepeatedlyChangesNothing() {
        save(FAMILY, DocumentStage.REVIEW, DocumentCheckState.PREPARED);
        reanalyze();
        long rows = countCheckRows();

        DocumentListResponse first = documents.findDocuments(OWNER, APPLICATION_ID, null);
        DocumentListResponse second = documents.findDocuments(OWNER, APPLICATION_ID, null);

        assertThat(second).isEqualTo(first);
        assertThat(countCheckRows()).isEqualTo(rows);
    }

    private void save(String requirementId, DocumentStage stage, DocumentCheckState state) {
        checks.saveCheck(OWNER, APPLICATION_ID, new DocumentCheckServiceRequest(requirementId, stage,
            new DocumentTargetKey("SELF"), state, null));
    }

    private void reanalyze() {
        Connection connection = DataSourceUtils.getConnection(dataSource);
        ScriptUtils.executeSqlScript(connection,
            new ClassPathResource("housingapplication/document-reanalysis-fixture.sql"));
    }

    /** 신청 구분은 기록의 판본·차수에 속하므로 픽스처가 공개한 차수 1의 신청 구분으로 옮긴다. */
    private void changeTrack(long applyTrackId) {
        jdbc.sql("update housing.housing_application_record set rule_revision = 1, apply_track_id = :track"
            + " where housing_application_record_id = :application")
            .param("track", applyTrackId).param("application", APPLICATION).update();
    }

    /** 저장 행의 (규칙 차수, 상태, 현재 항목 여부). 차수순. */
    private List<Tuple> findRows() {
        return jdbc.sql("""
            select rule_revision, preparation_state, is_current from housing.preparation_item
            where housing_application_record_id = :application order by rule_revision
            """).param("application", APPLICATION)
            .query((row, index) -> tuple(row.getInt(1), row.getString(2), row.getBoolean(3))).list();
    }

    private long countCheckRows() {
        return jdbc.sql("select count(*) from housing.preparation_item where housing_application_record_id = :id")
            .param("id", APPLICATION).query(Long.class).single();
    }

    private long countSubmissions() {
        return jdbc.sql("select count(*) from housing.document_submission_fact"
            + " where housing_application_record_id = :id").param("id", APPLICATION).query(Long.class).single();
    }

    private String findStatus() {
        return jdbc.sql("select current_status from housing.housing_application_record"
            + " where housing_application_record_id = :id").param("id", APPLICATION).query(String.class).single();
    }

    private static List<String> documentIds(DocumentListResponse response) {
        return response.groups().stream()
            .flatMap(group -> group.documents().stream())
            .map(Document::requirementId)
            .toList();
    }

    private static Document findDocument(DocumentListResponse response, String requirementId) {
        return response.groups().stream()
            .flatMap(group -> group.documents().stream())
            .filter(document -> document.requirementId().equals(requirementId))
            .findFirst()
            .orElseThrow();
    }

    /** 그 서류의 본인 항목. */
    private static Target findTarget(DocumentListResponse response, String requirementId) {
        return findDocument(response, requirementId).targets().stream()
            .filter(target -> target.targetKey().equals("SELF"))
            .findFirst()
            .orElseThrow();
    }
}
