package com.oinkoink.domain.preparation;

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
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.notice.application.NoticeFileService;
import com.oinkoink.domain.notice.application.dto.response.NoticeFilesResponse.FileItem;
import com.oinkoink.domain.preparation.application.DocumentCheckService;
import com.oinkoink.domain.preparation.application.DocumentListService;
import com.oinkoink.domain.preparation.application.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.preparation.application.dto.response.DocumentDetailResponse;
import com.oinkoink.domain.preparation.application.dto.response.DocumentDetailResponse.FormFile;
import com.oinkoink.domain.preparation.application.dto.response.DocumentListResponse;
import com.oinkoink.domain.preparation.application.dto.response.DocumentListResponse.Document;
import com.oinkoink.domain.preparation.application.dto.response.DocumentListResponse.DocumentInfo;
import com.oinkoink.domain.preparation.application.dto.response.DocumentListResponse.Group;
import com.oinkoink.domain.preparation.application.dto.response.DocumentListResponse.Target;
import com.oinkoink.domain.preparation.application.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.preparation.domain.DocumentCheckState;
import com.oinkoink.domain.preparation.domain.DocumentDecision;
import com.oinkoink.domain.preparation.domain.DocumentStage;
import com.oinkoink.domain.preparation.domain.DocumentTargetKey;
import com.oinkoink.support.TestcontainersConfiguration;

/** 공고 요건·판정 기록 JSON·체크 저장 행을 실제로 읽어 목록을 만드는지 검사한다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql",
    "/preparation/document-list-fixture.sql"})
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
    private MockMvc mvc;

    @Test
    void unauthenticatedRequestIsRejected() throws Exception {
        mvc.perform(get("/api/me/housing-applications/990301/documents")).andExpect(status().isUnauthorized());
    }

    @Test
    void currentStageListsOnlyNeededDocumentsGroupedBySource() {
        DocumentListResponse response = service.findDocuments(OWNER, JUDGED, null, false);

        assertThat(response.documentInfo()).isEqualTo(DocumentInfo.AVAILABLE);
        assertThat(response.currentStage()).isEqualTo(DocumentStage.REVIEW);
        assertThat(response.nextStage()).isEqualTo(DocumentStage.CONTRACT);
        assertThat(response.preview()).isFalse();
        assertThat(response.judged()).isTrue();
        assertThat(response.groups()).extracting(Group::acquireType, Group::count)
            .containsExactly(tuple("POST_FORM", 1), tuple("EXTERNAL_ISSUE", 2), tuple("MYMY", 1));
        // 판정상 불필요(04)·다른 신청 구분(06)·다른 단계(07)는 빠진다. 누락·과잉 없이 필요·확인 필요 4건
        assertThat(documents(response)).extracting(Document::requirementId)
            .containsExactly("DR-M08-03", "DR-M08-02", "DR-M08-01", "DR-M08-05");
        assertThat(response.totalCount()).isEqualTo(4);
    }

    @Test
    void householdDocumentHasOneItemPerPerson() {
        Document abstractCopy = findDocument(service.findDocuments(OWNER, JUDGED, null, false), "DR-M08-01");

        assertThat(abstractCopy.decision()).isEqualTo(DocumentDecision.REQUIRED);
        assertThat(abstractCopy.myMyAvailable()).isTrue();
        assertThat(abstractCopy.targets()).extracting(Target::targetKey, Target::label, Target::decision)
            .containsExactly(
                tuple("SELF", "본인", DocumentDecision.REQUIRED),
                tuple("PERSON:990801", "부모 1", DocumentDecision.REQUIRED),
                tuple("PERSON:990802", "부모 2", DocumentDecision.CHECK_NEEDED));
        assertThat(abstractCopy.targets().get(2).missingFields()).containsExactly("is_resident_together");
    }

    @Test
    void spouseAndUnlistedPeopleBecomeTheirOwnItems() {
        Document family = findDocument(service.findDocuments(OWNER, JUDGED, null, false), "DR-M08-02");

        assertThat(family.targets()).extracting(Target::targetKey, Target::label)
            .containsExactly(tuple("SELF", "본인"), tuple("SPOUSE", "배우자"), tuple("HOUSEHOLD", "세대원 수만큼"));
    }

    @Test
    void reasonQuestionAndWarningComeFromTheNotice() {
        DocumentListResponse response = service.findDocuments(OWNER, JUDGED, null, false);
        Document consent = findDocument(response, "DR-M08-03");
        Document disability = findDocument(response, "DR-M08-05");

        assertThat(consent.reasonText()).isEqualTo("모든 신청자가 제출");
        assertThat(disability.decision()).isEqualTo(DocumentDecision.CHECK_NEEDED);
        assertThat(disability.checkQuestion()).isEqualTo("장애인으로 등록되어 있습니까?");
        assertThat(disability.disqualifyNotes()).isEqualTo("허위 제출 시 당첨 취소");
    }

    @Test
    void fullViewAddsNotRequiredDocumentsAndPeople() {
        DocumentListResponse response = service.findDocuments(OWNER, JUDGED, null, true);

        assertThat(documents(response)).extracting(Document::requirementId)
            .contains("DR-M08-04").doesNotContain("DR-M08-06");
        assertThat(findDocument(response, "DR-M08-04").decision()).isEqualTo(DocumentDecision.NOT_REQUIRED);
        assertThat(findDocument(response, "DR-M08-01").targets()).extracting(Target::label)
            .containsExactly("본인", "부모 1", "부모 2", "자녀 1");
    }

    @Test
    void nextStageIsAPreview() {
        DocumentListResponse response = service.findDocuments(OWNER, JUDGED, DocumentStage.CONTRACT, false);

        assertThat(response.preview()).isTrue();
        assertThat(response.stage()).isEqualTo(DocumentStage.CONTRACT);
        assertThat(documents(response)).extracting(Document::requirementId).containsExactly("DR-M08-07");
    }

    @Test
    void savedCheckIsReadBack() {
        checks.saveCheck(OWNER, JUDGED, new DocumentCheckServiceRequest("DR-M08-01", DocumentStage.REVIEW,
            new DocumentTargetKey("PERSON:990801"), DocumentCheckState.PREPARED, LocalDate.of(2026, 10, 5)));

        Document abstractCopy = findDocument(service.findDocuments(OWNER, JUDGED, null, false), "DR-M08-01");

        assertThat(abstractCopy.targets()).extracting(Target::targetKey, Target::state, Target::issuedOn)
            .containsExactly(
                tuple("SELF", DocumentCheckState.UNPREPARED, null),
                tuple("PERSON:990801", DocumentCheckState.PREPARED, LocalDate.of(2026, 10, 5)),
                tuple("PERSON:990802", DocumentCheckState.UNPREPARED, null));
    }

    @Test
    void withoutJudgmentEveryDocumentNeedsChecking() {
        DocumentListResponse response = service.findDocuments(OWNER, NOT_JUDGED, null, false);

        assertThat(response.judged()).isFalse();
        assertThat(response.currentStage()).isEqualTo(DocumentStage.APPLY);
        assertThat(response.totalCount()).isEqualTo(5);
        assertThat(documents(response)).allSatisfy(document -> {
            assertThat(document.decision()).isEqualTo(DocumentDecision.CHECK_NEEDED);
            assertThat(document.targets()).extracting(Target::targetKey, Target::reason)
                .containsExactly(tuple("SELF", "NOT_JUDGED"));
        });
    }

    @Test
    void recordWithoutDocumentInformationPointsToTheSource() {
        DocumentListResponse manual = service.findDocuments(OWNER, "990104", null, false);
        DocumentListResponse noRequirements = service.findDocuments(OWNER, "990102", null, false);

        assertThat(manual.documentInfo()).isEqualTo(DocumentInfo.MISSING);
        assertThat(manual.sourceUrl()).isEqualTo("https://example.com/notice");
        assertThat(manual.groups()).isEmpty();
        assertThat(noRequirements.documentInfo()).isEqualTo(DocumentInfo.MISSING);
        assertThat(noRequirements.sourceUrl()).startsWith("https://www.i-sh.co.kr/");
    }

    @Test
    void recordWithoutTrackShowsCommonDocumentsAndAsksForTheTrack() {
        DocumentListResponse response = service.findDocuments(OWNER, "990103", null, false);

        assertThat(response.documentInfo()).isEqualTo(DocumentInfo.AVAILABLE);
        assertThat(response.trackNeeded()).isTrue();
        assertThat(response.groups()).isEmpty();
    }

    @Test
    void otherMembersRecordIsNotFound() {
        assertThatThrownBy(() -> service.findDocuments(OTHER_MEMBER, JUDGED, null, false))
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
        assertThat(detail.evidenceClauseIds()).containsExactly("C-M08-12");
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

        assertThat(form).isEqualTo(FormFile.of(notice, 12));
        assertThat(form.openAction()).isEqualTo("PDF_VIEWER");
    }

    @Test
    void attachedFormHasNoStartPage() {
        FormFile form = service.getDocument(OWNER, JUDGED, "DR-M08-05").formFile();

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
