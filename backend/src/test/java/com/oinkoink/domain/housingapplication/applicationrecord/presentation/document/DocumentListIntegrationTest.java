package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;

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
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentDetailResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentDetailResponse.FormFile;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.Document;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.DocumentInfo;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.Group;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.Target;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDecision;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentTargetKey;
import com.oinkoink.domain.notice.document.application.NoticeFileService;
import com.oinkoink.domain.notice.document.application.dto.response.NoticeFilesResponse.FileItem;
import com.oinkoink.support.TestcontainersConfiguration;

/** 공고 요건·체크 저장 행을 실제로 읽어 목록을 만들고, 판정 기록은 목록에 영향을 주지 않는지 검사한다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql",
    "/housingapplication/document-list-fixture.sql"})
class DocumentListIntegrationTest {
    private static final long OWNER = 990001L;
    private static final long OTHER_MEMBER = 990002L;
    /** 서류제출 대상, 판정 기록 있음 */
    private static final String JUDGED = "990301";
    /** 청년 전세임대, 판정 기록 없음 */
    private static final String NOT_JUDGED = "990302";

    @Autowired
    private DocumentListService service;

    @Autowired
    private DocumentCheckService checks;

    @Autowired
    private NoticeFileService noticeFiles;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private MockMvc mvc;

    @Test
    void unauthenticatedRequestIsRejected() throws Exception {
        mvc.perform(get("/api/me/housing-applications/990301/documents")).andExpect(status().isUnauthorized());
    }

    @Test
    void currentStageListsRequiredAndConditionalDocumentsGroupedBySource() {
        DocumentListResponse response = service.findDocuments(OWNER, JUDGED, null);

        assertThat(response.documentInfo()).isEqualTo(DocumentInfo.AVAILABLE);
        assertThat(response.currentStage()).isEqualTo(DocumentStage.REVIEW);
        assertThat(response.nextStage()).isEqualTo(DocumentStage.CONTRACT);
        assertThat(response.preview()).isFalse();
        assertThat(response.groups()).extracting(Group::acquireType, Group::count)
            .containsExactly(tuple("POST_FORM", 1), tuple("EXTERNAL_ISSUE", 3), tuple("MYMY", 1));
        // 다른 신청 구분(06)·다른 단계(07)만 빠진다. 해당자 서류(04·05)도 담는다
        assertThat(documents(response)).extracting(Document::requirementId, Document::decision)
            .containsExactly(
                tuple("DR-M08-03", DocumentDecision.REQUIRED),
                tuple("DR-M08-02", DocumentDecision.REQUIRED),
                tuple("DR-M08-01", DocumentDecision.REQUIRED),
                tuple("DR-M08-04", DocumentDecision.CONDITIONAL),
                tuple("DR-M08-05", DocumentDecision.CONDITIONAL));
        assertThat(response.totalCount()).isEqualTo(5);
    }

    @Test
    void evidenceClausesComeFromEvidenceLinks() {
        DocumentListResponse response = service.findDocuments(OWNER, JUDGED, null);

        // 추출은 근거를 payload_json이 아니라 evidence_link에 둔다(-638). 연결이 없는 서류는 빈 목록이다
        assertThat(findDocument(response, "DR-M08-01").evidenceClauseIds()).containsExactly("C-b40127b8-0025");
        assertThat(findDocument(response, "DR-M08-02").evidenceClauseIds()).isEmpty();
    }

    @Test
    void householdDocumentIsOneItemForTheWholeHousehold() {
        Document abstractCopy = findDocument(service.findDocuments(OWNER, JUDGED, null), "DR-M08-01");

        assertThat(abstractCopy.myMyAvailable()).isTrue();
        assertThat(abstractCopy.targets()).extracting(Target::targetKey, Target::label)
            .containsExactly(tuple("HOUSEHOLD", "세대원 수만큼"));
    }

    @Test
    void judgmentRecordDoesNotChangeTheList() {
        DocumentListResponse response = service.findDocuments(OWNER, JUDGED, null);

        // 가장 최근 판정은 04를 불필요, 02를 본인·배우자·세대원으로 봤지만 목록은 서류 묶음대로다
        Document rankCertificate = findDocument(response, "DR-M08-04");
        assertThat(rankCertificate.decision()).isEqualTo(DocumentDecision.CONDITIONAL);
        assertThat(rankCertificate.reasonText()).isEqualTo("청약 배점을 인정받으려는 경우");
        assertThat(findDocument(response, "DR-M08-02").targets()).extracting(Target::targetKey, Target::label)
            .containsExactly(tuple("SELF", "본인"));
    }

    @Test
    void reasonQuestionAndWarningComeFromTheNotice() {
        DocumentListResponse response = service.findDocuments(OWNER, JUDGED, null);
        Document consent = findDocument(response, "DR-M08-03");
        Document family = findDocument(response, "DR-M08-02");
        Document disability = findDocument(response, "DR-M08-05");

        assertThat(consent.reasonText()).isEqualTo("모든 신청자가 제출");
        assertThat(family.reasonText()).isEqualTo("공고에서 제출하도록 한 서류예요.");
        assertThat(family.checkQuestion()).isNull();
        assertThat(disability.reasonText()).isEqualTo("해당하는 경우에만 내는 서류예요. 공고문에서 조건을 확인해 주세요.");
        assertThat(disability.checkQuestion()).isEqualTo("장애인으로 등록되어 있습니까?");
        assertThat(disability.disqualifyNotes()).isEqualTo("허위 제출 시 당첨 취소");
    }

    @Test
    void conditionalDocumentsCarryTheirTargetGroup() {
        DocumentListResponse response = service.findDocuments(OWNER, JUDGED, null);

        // 04 「청약 배점을 인정받으려는 경우」 → 가점, 05 장애인증명서 → 장애인. 필수 서류는 유형이 없다(-642)
        assertThat(findDocument(response, "DR-M08-04").conditionGroup()).isEqualTo("가점");
        assertThat(findDocument(response, "DR-M08-05").conditionGroup()).isEqualTo("장애인");
        assertThat(findDocument(response, "DR-M08-01").conditionGroup()).isNull();
    }

    @Test
    void myGroupsComeFromTheRecordedApplicantType() {
        // 990301은 청년 신청 구분이고 선정순위를 답하지 않았다(-642)
        assertThat(service.findDocuments(OWNER, JUDGED, null).myConditionGroups()).containsExactly("청년·대학생");
        assertThat(service.findDocuments(OWNER, "990104", null).myConditionGroups()).isEmpty();
    }

    @Test
    void myGroupsPreferTheApplicantTypeTheMemberChose() {
        // 신청 구분은 청년이어도 등록 때 고른 신청자 유형(신혼부부)을 먼저 본다(-642)
        jdbc.sql("""
            update housing.housing_application_record set answers_json = '{"applicantType":{"answerState":"ANSWERED",
              "value":"NEWLYWED","basis":"USER"},"supplyClass":{"answerState":"UNKNOWN"},
              "priorityCategory":{"answerState":"UNKNOWN"}}'::jsonb
            where housing_application_record_id = 990301
            """).update();

        assertThat(service.findDocuments(OWNER, JUDGED, null).myConditionGroups()).containsExactly("신혼부부·신생아");
    }

    @Test
    void nextStageIsAPreview() {
        DocumentListResponse response = service.findDocuments(OWNER, JUDGED, DocumentStage.CONTRACT);

        assertThat(response.preview()).isTrue();
        assertThat(response.stage()).isEqualTo(DocumentStage.CONTRACT);
        assertThat(documents(response)).extracting(Document::requirementId, Document::decision)
            .containsExactly(tuple("DR-M08-07", DocumentDecision.REQUIRED));
    }

    @Test
    void savedCheckIsReadBack() {
        checks.saveCheck(OWNER, JUDGED, new DocumentCheckServiceRequest("DR-M08-01", DocumentStage.REVIEW,
            new DocumentTargetKey("HOUSEHOLD"), DocumentCheckState.PREPARED, LocalDate.of(2026, 10, 5)));

        Document abstractCopy = findDocument(service.findDocuments(OWNER, JUDGED, null), "DR-M08-01");

        assertThat(abstractCopy.targets()).extracting(Target::targetKey, Target::state, Target::issuedOn)
            .containsExactly(tuple("HOUSEHOLD", DocumentCheckState.PREPARED, LocalDate.of(2026, 10, 5)));
    }

    @Test
    void withoutJudgmentCommonAndEligibilityDocumentsAreRequired() {
        DocumentListResponse response = service.findDocuments(OWNER, NOT_JUDGED, null);

        assertThat(response.currentStage()).isEqualTo(DocumentStage.APPLY);
        assertThat(response.totalCount()).isEqualTo(5);
        assertThat(documents(response)).allSatisfy(document ->
            assertThat(document.targets()).extracting(Target::targetKey).containsExactly("SELF"));
        // -680 자격 증빙 중 청년(내 유형) 대학생 증명은 필수, 수급자 증명서는 수급자 순위를 고르지 않아 해당자 서류다
        assertThat(documents(response)).extracting(Document::name, Document::decision, Document::conditionGroup)
            .contains(tuple("대학생 증명서류(재학·휴학증명서 등)", DocumentDecision.REQUIRED, null),
                tuple("수급자 증명서", DocumentDecision.CONDITIONAL, "수급자"));
        assertThat(documents(response)).filteredOn(document -> document.decision() == DocumentDecision.REQUIRED)
            .hasSize(4);
    }

    @Test
    void eligibilityProofOfMyPriorityIsRequired() {
        // -680 수급자 순위(R-YJ26-05)를 고르면 수급자 증명서가 필수가 된다
        jdbc.sql("""
            update housing.housing_application_record set answers_json = '{"applicantType":{"answerState":"UNKNOWN"},
              "supplyClass":{"answerState":"UNKNOWN"},"priorityCategory":{"answerState":"ANSWERED","rank":1,
              "conditionId":"R-YJ26-05","basis":"USER"}}'::jsonb
            where housing_application_record_id = 990302
            """).update();

        DocumentListResponse response = service.findDocuments(OWNER, NOT_JUDGED, null);

        assertThat(response.myConditionGroups()).startsWith("수급자");
        assertThat(documents(response)).extracting(Document::name, Document::decision)
            .contains(tuple("수급자 증명서", DocumentDecision.REQUIRED));
    }

    @Test
    void recordWithoutDocumentInformationPointsToTheSource() {
        DocumentListResponse manual = service.findDocuments(OWNER, "990104", null);
        DocumentListResponse noRequirements = service.findDocuments(OWNER, "990102", null);

        assertThat(manual.documentInfo()).isEqualTo(DocumentInfo.MISSING);
        assertThat(manual.sourceUrl()).isEqualTo("https://example.com/notice");
        assertThat(manual.groups()).isEmpty();
        assertThat(noRequirements.documentInfo()).isEqualTo(DocumentInfo.MISSING);
        assertThat(noRequirements.sourceUrl()).startsWith("https://www.i-sh.co.kr/");
    }

    @Test
    void recordWithoutTrackShowsCommonDocumentsAndAsksForTheTrack() {
        DocumentListResponse response = service.findDocuments(OWNER, "990103", null);

        assertThat(response.documentInfo()).isEqualTo(DocumentInfo.AVAILABLE);
        assertThat(response.trackNeeded()).isTrue();
        assertThat(response.groups()).isEmpty();
    }

    @Test
    void otherMembersRecordIsNotFound() {
        assertThatThrownBy(() -> service.findDocuments(OTHER_MEMBER, JUDGED, null))
            .isInstanceOf(ApplicationNotFoundException.class);
        assertThatThrownBy(() -> service.getDocument(OTHER_MEMBER, JUDGED, "DR-M08-01"))
            .isInstanceOf(ApplicationNotFoundException.class);
    }

    @Test
    void noticeDateCriteriaBecomesADate() {
        DocumentDetailResponse detail = service.getDocument(OWNER, JUDGED, "DR-M08-01");

        assertThat(detail.issuer()).isEqualTo("주민센터·정부24");
        assertThat(detail.onlineIssue()).isEqualTo("정부24 온라인 발급");
        assertThat(detail.submitMethods()).isEqualTo("LH청약플러스 온라인 제출");
        assertThat(detail.evidenceClauseIds()).containsExactly("C-b40127b8-0025");
        assertThat(detail.issueCriteria().issuedFrom()).isEqualTo(LocalDate.of(2026, 10, 2));
        assertThat(detail.issueCriteria().text()).isEqualTo("2026.10.02 이후 발급분");
    }

    @Test
    void criteriaWithoutDateStayAsWordsOrMissing() {
        DocumentDetailResponse submitDate = service.getDocument(OWNER, JUDGED, "DR-M08-07");
        DocumentDetailResponse missing = service.getDocument(OWNER, JUDGED, "DR-M08-02");

        assertThat(submitDate.issueCriteria().issuedFrom()).isNull();
        assertThat(submitDate.issueCriteria().text()).isEqualTo("제출일 기준 30일 이내 발급분");
        assertThat(missing.issueCriteria().missing()).isTrue();
        assertThat(missing.issueCriteria().issuedFrom()).isNull();
        assertThat(missing.issuer()).isNull();
    }

    @Test
    void formInsideNoticeIsTheSameRowAsNoticeFilesWithItsStartPage() {
        FormFile form = service.getDocument(OWNER, JUDGED, "DR-M08-03").formFile();
        FileItem notice = noticeFiles.getFiles("N-M08").files().stream()
            .filter(file -> file.fileId().equals("DOC-b40127b8ea0f0d07"))
            .findFirst().orElseThrow();

        assertThat(form).isNotNull().isEqualTo(FormFile.of(notice, 12));
        assertThat(form.openAction()).isEqualTo("PDF_VIEWER");
    }

    @Test
    void attachedFormHasNoStartPage() {
        FormFile form = service.getDocument(OWNER, JUDGED, "DR-M08-05").formFile();

        assertThat(form).isNotNull();
        assertThat(form.fileId()).isEqualTo("DOC-52279bd57fac9b00");
        assertThat(form.pageFrom()).isNull();
    }

    @Test
    void noFormOrFormOfAnotherVersionIsNull() {
        assertThat(service.getDocument(OWNER, JUDGED, "DR-M08-01").formFile()).isNull();
        assertThat(service.getDocument(OWNER, JUDGED, "DR-M08-02").formFile()).isNull();
    }

    @Test
    void unknownRequirementAndManualRecordHaveNoDetail() {
        assertThatThrownBy(() -> service.getDocument(OWNER, JUDGED, "DR-NONE"))
            .isInstanceOf(DocumentRequirementNotFoundException.class);
        assertThatThrownBy(() -> service.getDocument(OWNER, "990104", "DR-M08-01"))
            .isInstanceOf(DocumentRequirementNotFoundException.class);
    }

    private static List<Document> documents(DocumentListResponse response) {
        return response.groups().stream().flatMap(group -> group.documents().stream()).toList();
    }

    private static Document findDocument(DocumentListResponse response, String requirementId) {
        return documents(response).stream()
            .filter(document -> document.requirementId().equals(requirementId))
            .findFirst()
            .orElseThrow();
    }
}
