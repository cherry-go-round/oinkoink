package com.oinkoink.domain.housingapplication;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentListService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentDetailResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentDetailResponse.FormFile;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentDetailResponse.IssueCriteriaView;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.DocumentInfo;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.DocumentListController;

@WebMvcTest(DocumentListController.class)
@AutoConfigureMockMvc(addFilters = false)
class DocumentListControllerTest {
    private static final String URL = "/api/me/housing-applications/10/documents";

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private DocumentListService service;

    @BeforeEach
    void authenticate() {
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(7L, null, List.of()));
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void stageIsPassedToTheServiceAndTheOldFullViewParameterIsIgnored() throws Exception {
        when(service.findDocuments(7L, "10", DocumentStage.CONTRACT)).thenReturn(new DocumentListResponse("10",
            DocumentInfo.AVAILABLE, null, DocumentStage.REVIEW, DocumentStage.CONTRACT, DocumentStage.CONTRACT, true,
            false, List.of(), 0, List.of()));

        mvc.perform(get(URL).param("stage", "CONTRACT").param("includeNotRequired", "true"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.currentStage").value("REVIEW"))
            .andExpect(jsonPath("$.data.preview").value(true));
    }

    @Test
    void listDefaultsToTheCurrentStage() throws Exception {
        when(service.findDocuments(7L, "10", null)).thenReturn(new DocumentListResponse("10",
            DocumentInfo.MISSING, "https://example.com", DocumentStage.APPLY, null, DocumentStage.APPLY, false,
            false, List.of(), 0, List.of()));

        mvc.perform(get(URL)).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.documentInfo").value("MISSING"));
    }

    @Test
    void unknownStageIsABadRequest() throws Exception {
        mvc.perform(get(URL).param("stage", "LATER")).andExpect(status().isBadRequest());
    }

    @Test
    void detailCarriesTheIssueGuide() throws Exception {
        when(service.getDocument(7L, "10", "DR-1")).thenReturn(new DocumentDetailResponse("DR-1",
            DocumentStage.REVIEW, "주민등록표초본", List.of("EXTERNAL_ISSUE"), false, null, "주민센터",
            new IssueCriteriaView("NOTICE_DATE", "AFTER", null, LocalDate.of(2026, 10, 2), "2026.10.02 이후 발급분",
                false),
            null, null, null, null, null, null, List.of(),
            new FormFile("DOC-1", "NOTICE", "PDF", null, "공고문.pdf", "PDF_VIEWER", "https://apply.lh.or.kr/1", null,
                12)));

        mvc.perform(get(URL + "/DR-1")).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.issuer").value("주민센터"))
            .andExpect(jsonPath("$.data.formFile.fileId").value("DOC-1"))
            .andExpect(jsonPath("$.data.formFile.openAction").value("PDF_VIEWER"))
            .andExpect(jsonPath("$.data.formFile.pageFrom").value(12))
            .andExpect(jsonPath("$.data.issueCriteria.issuedFrom").value("2026-10-02"))
            .andExpect(jsonPath("$.data.issueCriteria.text").value("2026.10.02 이후 발급분"));
    }

    @Test
    void missingRecordAndRequirementAreNotFound() throws Exception {
        when(service.findDocuments(7L, "10", null)).thenThrow(new ApplicationNotFoundException("10"));
        when(service.getDocument(7L, "10", "DR-1")).thenThrow(new DocumentRequirementNotFoundException());

        mvc.perform(get(URL)).andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(get(URL + "/DR-1")).andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("DOCUMENT_REQUIREMENT_NOT_FOUND"));
    }
}
