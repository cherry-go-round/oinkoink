package com.oinkoink.domain.housingapplication.applicationrecord.presentation;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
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

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationScope;
import com.oinkoink.domain.housingapplication.applicationrecord.application.MyApplicationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse.NextSchedule;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;

@WebMvcTest(MyApplicationController.class)
@AutoConfigureMockMvc(addFilters = false)
class MyApplicationControllerTest {
    private static final OffsetDateTime AS_OF = OffsetDateTime.parse("2026-11-04T09:30:00+09:00");

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private MyApplicationService service;

    @Test
    void listBindsScopeAndNoticeAndKeepsNullFields() throws Exception {
        var item = new Item("1024", "N-M08", "LH", "제주 청년 매입임대", false, "STANDARD", false, "DOCUMENT_TARGET",
            null, AS_OF, "YOUTH", "GENERAL", null, null,
            new NextSchedule("DOC_SUBMIT", "END", "서류 제출", "FIXED", LocalDate.of(2026, 11, 10), null),
            "SUBMIT_DOCUMENTS", null);
        when(service.findApplications(7L, ApplicationScope.ACTIVE, "N-M08"))
            .thenReturn(new MyApplicationListResponse(AS_OF, List.of(item)));

        mvc.perform(get("/api/me/housing-applications").param("scope", "ACTIVE").param("noticeId", "N-M08"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].applicationId").value("1024"))
            .andExpect(jsonPath("$.data.items[0].completed").value(false))
            .andExpect(jsonPath("$.data.items[0].terminationReason").isEmpty())
            .andExpect(jsonPath("$.data.items[0].priorityCategory").isEmpty())
            .andExpect(jsonPath("$.data.items[0].nextSchedule.date").value("2026-11-10"))
            .andExpect(jsonPath("$.data.items[0].nextSchedule.point").value("END"))
            .andExpect(jsonPath("$.data.items[0].nextTaskGuide").value("SUBMIT_DOCUMENTS"))
            .andExpect(jsonPath("$.data.items[0].house").isEmpty());
    }

    @Test
    void listWithoutScopeAsksForAllRecords() throws Exception {
        when(service.findApplications(7L, null, null)).thenReturn(new MyApplicationListResponse(AS_OF, List.of()));
        mvc.perform(get("/api/me/housing-applications"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.items").isEmpty());
    }

    @Test
    void unknownScopeIsBadRequestBeforeService() throws Exception {
        mvc.perform(get("/api/me/housing-applications").param("scope", "CANCELED"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.success").value(false));
        verifyNoInteractions(service);
    }

    @Test
    void missingOrOthersRecordIsApplicationNotFound() throws Exception {
        when(service.getApplication(7L, "990201")).thenThrow(new ApplicationNotFoundException("990201"));
        mvc.perform(get("/api/me/housing-applications/990201"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("APPLICATION_NOT_FOUND"));
    }

    @BeforeEach
    void authenticate() {
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(7L, null, List.of()));
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }
}
