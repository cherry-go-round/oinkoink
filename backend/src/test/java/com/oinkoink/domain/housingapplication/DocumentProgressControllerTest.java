package com.oinkoink.domain.housingapplication;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.LocalTime;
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

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentProgressService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.Deadline;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.Group;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.Progress;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse.StageBasis;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.DocumentProgressController;

@WebMvcTest(DocumentProgressController.class)
@AutoConfigureMockMvc(addFilters = false)
class DocumentProgressControllerTest {
    private static final String URL = "/api/me/housing-applications/10/document-progress";

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private DocumentProgressService service;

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
    void progressCarriesCountsBasisAndDeadline() throws Exception {
        when(service.getProgress(7L, "10")).thenReturn(new DocumentProgressResponse(
            "10",
            Progress.READY,
            DocumentStage.REVIEW,
            new StageBasis("DOCUMENT_TARGET", "STANDARD"),
            false,
            1,
            2,
            3,
            List.of(new Group("EXTERNAL_ISSUE", 1, 2)),
            new Deadline("DOC_SUBMIT", "END", "서류제출", "FIXED", LocalDate.of(2026, 10, 28), LocalTime.of(16, 0))));

        mvc.perform(get(URL)).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.progress").value("READY"))
            .andExpect(jsonPath("$.data.basis.status").value("DOCUMENT_TARGET"))
            .andExpect(jsonPath("$.data.prepared").value(1))
            .andExpect(jsonPath("$.data.total").value(2))
            .andExpect(jsonPath("$.data.conditionalCount").value(3))
            .andExpect(jsonPath("$.data.groups[0].acquireType").value("EXTERNAL_ISSUE"))
            .andExpect(jsonPath("$.data.deadline.date").value("2026-10-28"))
            .andExpect(jsonPath("$.data.deadline.time").value("16:00"));
    }

    @Test
    void missingRecordIsNotFound() throws Exception {
        when(service.getProgress(7L, "10")).thenThrow(new ApplicationNotFoundException("10"));

        mvc.perform(get(URL)).andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("APPLICATION_NOT_FOUND"));
    }
}
