package com.oinkoink.domain.preparation;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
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

import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.preparation.application.NextTaskService;
import com.oinkoink.domain.preparation.application.dto.response.NextTaskResponse;
import com.oinkoink.domain.preparation.application.dto.response.NextTaskResponse.Due;
import com.oinkoink.domain.preparation.application.dto.response.NextTaskResponse.Task;
import com.oinkoink.domain.preparation.application.dto.response.NextTaskResponse.TaskDue;
import com.oinkoink.domain.preparation.presentation.NextTaskController;

@WebMvcTest(NextTaskController.class)
@AutoConfigureMockMvc(addFilters = false)
class NextTaskControllerTest {
    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private NextTaskService service;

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
    void returnsGuideDueAndTasksWithSourceLabelsForTheAuthenticatedMember() throws Exception {
        var due = new Due("DOC_SUBMIT", "END", "서류제출", "FIXED", LocalDate.of(2026, 11, 12), LocalTime.of(17, 0));
        var notice = new Task("NOTICE:NA-1", "NOTICE", "DOC_SUBMIT", "서류 제출", "온라인 제출",
            new TaskDue("FIXED", "END", LocalDate.of(2026, 11, 12), LocalTime.of(17, 0)), true, "REVIEW", true, false,
            null, null);
        var unresolved = new Task("NOTICE:NA-2", "NOTICE", "HOUSE_SELECT", "동호 선택", null, null, false, null, false,
            null, null, null);
        var custom = new Task("CUSTOM:12", "CUSTOM", null, "주민센터", null,
            new TaskDue("FIXED", null, LocalDate.of(2026, 11, 8), null), true, null, false, false, "12", "등본 2부");
        when(service.getNextTasks(7, "1024")).thenReturn(new NextTaskResponse(
            OffsetDateTime.parse("2026-11-06T10:00:00+09:00"), "1024", true, "DOCUMENT_TARGET", "STANDARD",
            "SUBMIT_DOCUMENTS", due, false, List.of(notice, custom, unresolved)));

        mvc.perform(get("/api/me/housing-applications/1024/next-tasks"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.guide").value("SUBMIT_DOCUMENTS"))
            .andExpect(jsonPath("$.data.due.time").value("17:00"))
            .andExpect(jsonPath("$.data.due.point").value("END"))
            .andExpect(jsonPath("$.data.tasks[0].source").value("NOTICE"))
            .andExpect(jsonPath("$.data.tasks[0].documentStage").value("REVIEW"))
            .andExpect(jsonPath("$.data.tasks[1].source").value("CUSTOM"))
            .andExpect(jsonPath("$.data.tasks[1].due.time").isEmpty())
            .andExpect(jsonPath("$.data.tasks[2].verified").value(false))
            .andExpect(jsonPath("$.data.tasks[2].due").isEmpty())
            .andExpect(jsonPath("$.data.tasks[2].completed").isEmpty());
    }

    @Test
    void missingOrForeignRecordIsNotFound() throws Exception {
        when(service.getNextTasks(7, "abc")).thenThrow(new ApplicationNotFoundException("abc"));
        mvc.perform(get("/api/me/housing-applications/abc/next-tasks"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("APPLICATION_NOT_FOUND"));
    }
}
