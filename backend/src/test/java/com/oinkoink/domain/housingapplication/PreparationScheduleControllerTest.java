package com.oinkoink.domain.housingapplication;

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

import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.PreparationScheduleService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.PreparationScheduleResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.schedule.PreparationScheduleController;

@WebMvcTest(PreparationScheduleController.class)
@AutoConfigureMockMvc(addFilters = false)
class PreparationScheduleControllerTest {
    private static final OffsetDateTime ASOF = OffsetDateTime.parse("2026-11-05T10:00:00+09:00");

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private PreparationScheduleService service;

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
    void monthBoundariesAndSingleDateUseAuthenticatedMember() throws Exception {
        for (String month : List.of("2024-02", "2026-12", "2027-01")) {
            var selected = java.time.YearMonth.parse(month);
            var from = selected.atDay(1);
            var to = selected.atEndOfMonth();
            when(service.findSchedules(7, from, to))
                .thenReturn(new PreparationScheduleResponse(ASOF, from, to, List.of()));
            mvc.perform(get("/api/me/preparation/schedules").param("month", month))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.to").value(to.toString()))
                .andExpect(jsonPath("$.data.events").isEmpty());
        }
        LocalDate day = LocalDate.of(2026, 11, 5);
        when(service.findSchedules(7, day, day)).thenReturn(new PreparationScheduleResponse(ASOF, day, day, List.of()));
        mvc.perform(get("/api/me/preparation/schedules").param("date", day.toString()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.from").value(day.toString()));
    }

    @Test
    void missingAmbiguousAndInvalidDatesAreRejected() throws Exception {
        mvc.perform(get("/api/me/preparation/schedules")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/me/preparation/schedules").param("month", "2026-11").param("date", "2026-11-05"))
            .andExpect(status().isBadRequest());
        for (String date : List.of("2026-02-29", "2026-13-01", "2026-1-1", "")) {
            mvc.perform(get("/api/me/preparation/schedules").param("date", date))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        }
    }
}
