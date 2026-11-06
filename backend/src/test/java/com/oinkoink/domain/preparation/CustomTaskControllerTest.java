package com.oinkoink.domain.preparation;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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

import com.oinkoink.domain.preparation.application.CustomTaskService;
import com.oinkoink.domain.preparation.application.dto.response.CustomTask;
import com.oinkoink.domain.preparation.presentation.CustomTaskController;

@WebMvcTest(CustomTaskController.class)
@AutoConfigureMockMvc(addFilters = false)
class CustomTaskControllerTest {
    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private CustomTaskService service;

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
    void createReturnsCreatedEnvelopeAndUsesAuthenticatedMember() throws Exception {
        when(service.createTask(eq(7L), any())).thenReturn(
            new CustomTask("1", "CUSTOM", "task", null, null, null, null, false));
        mvc.perform(post("/api/me/custom-tasks").contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"task\"}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.data.source").value("CUSTOM"));
    }

    @Test
    void missingTitleOrCompletionIsRejected() throws Exception {
        mvc.perform(post("/api/me/custom-tasks").contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest());
        mvc.perform(put("/api/me/custom-tasks/1/completion").contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest());
    }
}
