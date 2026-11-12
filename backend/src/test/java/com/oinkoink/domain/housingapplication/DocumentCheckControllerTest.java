package com.oinkoink.domain.housingapplication;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentCheckService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentCheckResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentStageNotCurrentException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.MyMyNotAvailableException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationClosedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStageSubmittedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssuedOnWarning;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.DocumentCheckController;

@WebMvcTest(DocumentCheckController.class)
@AutoConfigureMockMvc(addFilters = false)
class DocumentCheckControllerTest {
    private static final String URL = "/api/me/housing-applications/10/document-checks";
    private static final String BODY = """
        {"requirementId":"DR-1","stage":"REVIEW","targetKey":"SELF","state":"PREPARED","issuedOn":"2026-10-01"}
        """;

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private DocumentCheckService service;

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
    void savedCheckIsReturnedWithWarningCodes() throws Exception {
        when(service.saveCheck(eq(7L), eq("10"), any())).thenReturn(new DocumentCheckResponse("DR-1",
            DocumentStage.REVIEW, "SELF", DocumentCheckState.PREPARED, null,
            List.of(IssuedOnWarning.ISSUED_BEFORE_NOTICE_DATE)));

        send(BODY).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.requirementId").value("DR-1"))
            .andExpect(jsonPath("$.data.state").value("PREPARED"))
            .andExpect(jsonPath("$.data.warnings[0]").value("ISSUED_BEFORE_NOTICE_DATE"));
    }

    @Test
    void missingFieldsAndUnknownTargetFormatAreRejected() throws Exception {
        send("{}").andExpect(status().isBadRequest());
        send(BODY.replace("SELF", "ME")).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void unknownEnumValueIsMalformed() throws Exception {
        send(BODY.replace("REVIEW", "NONE")).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("MALFORMED_REQUEST"));
    }

    @Test
    void failuresMapToSpecifiedCodes() throws Exception {
        expectFailure(new ApplicationNotFoundException("10"), 404, "APPLICATION_NOT_FOUND");
        expectFailure(new DocumentRequirementNotFoundException(), 404, "DOCUMENT_REQUIREMENT_NOT_FOUND");
        expectFailure(new ApplicationClosedException("10"), 409, "APPLICATION_CLOSED");
        expectFailure(new DocumentStageNotCurrentException(), 409, "DOCUMENT_STAGE_NOT_CURRENT");
        expectFailure(new DocumentStageSubmittedException(), 409, "DOCUMENT_STAGE_SUBMITTED");
        expectFailure(new MyMyNotAvailableException(), 409, "MYMY_NOT_AVAILABLE");
        expectFailure(new IllegalArgumentException("세대원"), 400, "VALIDATION_FAILED");
    }

    private void expectFailure(RuntimeException failure, int httpStatus, String code) throws Exception {
        when(service.saveCheck(eq(7L), eq("10"), any())).thenThrow(failure);
        send(BODY).andExpect(status().is(httpStatus)).andExpect(jsonPath("$.error.code").value(code));
    }

    private ResultActions send(String body) throws Exception {
        return mvc.perform(put(URL).contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
