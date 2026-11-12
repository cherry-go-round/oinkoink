package com.oinkoink.domain.housingapplication.applicationrecord.presentation.confirmation;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.StatusConfirmationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse.Option;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse.Schedule;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.ConfirmationHide;

@WebMvcTest(StatusConfirmationController.class)
@AutoConfigureMockMvc(addFilters = false)
class StatusConfirmationControllerTest {
    private static final String HIDE_URL = "/api/me/housing-applications/1024/status-confirmations/hidden";

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private StatusConfirmationService service;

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
    void listsConfirmationsWithAnswersAndSaveMethods() throws Exception {
        var item = new Item("SUBMITTED:DOC_TARGET_ANNOUNCE", "1024", "N-M08", "제주 청년 매입임대", "SUBMITTED",
            "STANDARD", new Schedule("DOC_TARGET_ANNOUNCE", "서류제출 대상자 발표", null, LocalDate.of(2026, 10, 19),
                LocalTime.of(16, 0)),
            List.of(new Option("DOCUMENT_TARGET", "STATUS", "DOCUMENT_TARGET", null, null),
                new Option("NOT_SELECTED", "STATUS", "CLOSED", "NOT_SELECTED", null),
                new Option("NOT_YET", "NONE", null, null, null)));
        when(service.findConfirmations(7)).thenReturn(new StatusConfirmationResponse(
            OffsetDateTime.parse("2026-10-21T10:00:00+09:00"), List.of(item)));

        mvc.perform(get("/api/me/housing-applications/status-confirmations"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].confirmationKey").value("SUBMITTED:DOC_TARGET_ANNOUNCE"))
            .andExpect(jsonPath("$.data.items[0].schedule.time").value("16:00"))
            .andExpect(jsonPath("$.data.items[0].options[1].terminationReason").value("NOT_SELECTED"))
            .andExpect(jsonPath("$.data.items[0].options[2].save").value("NONE"))
            .andExpect(jsonPath("$.data.items[0].options[2].status").isEmpty());
    }

    @Test
    void hidesOneConfirmationForTheAuthenticatedMember() throws Exception {
        mvc.perform(put(HIDE_URL).contentType(MediaType.APPLICATION_JSON)
                .content("{\"confirmationKey\":\"SUBMITTED:DOC_TARGET_ANNOUNCE\",\"hide\":\"PERMANENT\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true));
        verify(service).hideConfirmation(7, "1024", "SUBMITTED:DOC_TARGET_ANNOUNCE", ConfirmationHide.PERMANENT);
    }

    @Test
    void missingOrUnknownInputIsRejectedBeforeSaving() throws Exception {
        mvc.perform(put(HIDE_URL).contentType(MediaType.APPLICATION_JSON).content("{\"hide\":\"TODAY\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(put(HIDE_URL).contentType(MediaType.APPLICATION_JSON)
                .content("{\"confirmationKey\":\"SUBMITTED:DOC_TARGET_ANNOUNCE\",\"hide\":\"FOREVER\"}"))
            .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test
    void unknownKeyIsBadRequestAndForeignRecordIsNotFound() throws Exception {
        doThrow(new InvalidApplicationRecordException("모르는 상태 확인 건입니다."))
            .when(service).hideConfirmation(anyLong(), anyString(), any(), any());
        mvc.perform(put(HIDE_URL).contentType(MediaType.APPLICATION_JSON)
                .content("{\"confirmationKey\":\"SUBMITTED:CONTRACT\",\"hide\":\"TODAY\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));

        doThrow(new ApplicationNotFoundException("1024"))
            .when(service).hideConfirmation(anyLong(), anyString(), any(), any());
        mvc.perform(put(HIDE_URL).contentType(MediaType.APPLICATION_JSON)
                .content("{\"confirmationKey\":\"SUBMITTED:DOC_TARGET_ANNOUNCE\",\"hide\":\"TODAY\"}"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("APPLICATION_NOT_FOUND"));
    }
}
