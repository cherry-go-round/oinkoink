package com.oinkoink.domain.housingapplication.applicationrecord.presentation.multipleapplication;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.housingapplication.applicationrecord.application.MyApplicationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.MultipleApplicationGuidanceService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.MyApplicationController;

@WebMvcTest({MultipleApplicationGuidanceController.class, MyApplicationController.class})
@AutoConfigureMockMvc(addFilters = false)
class MultipleApplicationGuidanceControllerTest {
    private static final String URL = "/api/me/housing-applications/multiple-application-notices";

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private MultipleApplicationGuidanceService service;

    @MockitoBean
    private MyApplicationService applications;

    @Test
    @DisplayName("인증 회원의 카드 안내를 B15 필드로 내리고 B3 상세 경로로 넘기지 않는다")
    void returnsNoticesOfAuthenticatedMember() throws Exception {
        when(service.findActiveNotices(7L)).thenReturn(new MultipleApplicationGuidanceResponse(1, List.of(
            new Item(
                "1024",
                "dup-jeju",
                "DOC_SUBMITTED",
                Label.FUTURE_IMPACT,
                Wording.WILL_RESTRICT,
                "N-M08",
                "제주 청년매입",
                ReleaseEvent.ANNOUNCEMENT,
                LocalDate.of(2026, 12, 14),
                false,
                List.of("청년매입임대", "신혼매입임대")))));

        mvc.perform(get(URL))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(1))
            .andExpect(jsonPath("$.data.items[0].applicationId").value("1024"))
            .andExpect(jsonPath("$.data.items[0].label").value("FUTURE_IMPACT"))
            .andExpect(jsonPath("$.data.items[0].wording").value("WILL_RESTRICT"))
            .andExpect(jsonPath("$.data.items[0].sameTypeNames[1]").value("신혼매입임대"));
        verifyNoInteractions(applications);
    }

    @Test
    @DisplayName("예비 지위 교체 안내는 상대 공고 필드를 내리고 다른 안내는 null로 내린다")
    void returnsCounterpartOnlyForReserveReplacement() throws Exception {
        when(service.findActiveNotices(7L)).thenReturn(new MultipleApplicationGuidanceResponse(2, List.of(
            new Item("1024", "dup-m08", "RESERVE_REPLACED", Label.STATUS_CHECK, Wording.RESERVE_MAY_BE_REPLACED,
                "N-M08", "김제 국민임대", ReleaseEvent.STATUS_END, null, false, List.of(), "N-SH428", "서울 국민임대"),
            new Item("1025", "dup-jeju", "DOC_SUBMITTED", Label.FUTURE_IMPACT, Wording.WILL_RESTRICT,
                "N-M08", "제주 청년매입", ReleaseEvent.ANNOUNCEMENT, null, false, List.of()))));

        mvc.perform(get(URL))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].wording").value("RESERVE_MAY_BE_REPLACED"))
            .andExpect(jsonPath("$.data.items[0].restrictionCode").value("RESERVE_REPLACED"))
            .andExpect(jsonPath("$.data.items[0].counterpartNoticeId").value("N-SH428"))
            .andExpect(jsonPath("$.data.items[0].counterpartNoticeName").value("서울 국민임대"))
            .andExpect(jsonPath("$.data.items[1].counterpartNoticeId").value(org.hamcrest.Matchers.nullValue()));
    }

    @Test
    @DisplayName("입주 명부 제외 안내는 상대 공고와 상대 기록 상태를 내리고 다른 안내는 상태를 null로 내린다")
    void returnsCounterpartStatusOnlyForMoveInClear() throws Exception {
        when(service.findActiveNotices(7L)).thenReturn(new MultipleApplicationGuidanceResponse(2, List.of(
            new Item("1024", "dup-m08", "MOVE_IN_CLEAR", Label.STATUS_CHECK, Wording.MOVE_IN_WILL_CLEAR,
                "N-M08", "김제 국민임대", ReleaseEvent.STATUS_END, null, false, List.of(), "N-SH428", "서울 국민임대",
                "CONTRACTED"),
            new Item("1025", "dup-m08", "RESERVE_REPLACED", Label.STATUS_CHECK, Wording.RESERVE_MAY_BE_REPLACED,
                "N-M08", "김제 국민임대", ReleaseEvent.STATUS_END, null, false, List.of(), "N-SH428",
                "서울 국민임대"))));

        mvc.perform(get(URL))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].wording").value("MOVE_IN_WILL_CLEAR"))
            .andExpect(jsonPath("$.data.items[0].restrictionCode").value("MOVE_IN_CLEAR"))
            .andExpect(jsonPath("$.data.items[0].counterpartNoticeName").value("서울 국민임대"))
            .andExpect(jsonPath("$.data.items[0].counterpartStatus").value("CONTRACTED"))
            .andExpect(jsonPath("$.data.items[1].counterpartStatus").value(org.hamcrest.Matchers.nullValue()));
    }

    @Test
    @DisplayName("안내가 없으면 200과 건수 0, 빈 목록이다")
    void noNoticesIsEmptyList() throws Exception {
        when(service.findActiveNotices(7L)).thenReturn(new MultipleApplicationGuidanceResponse(0, List.of()));

        mvc.perform(get(URL))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(0))
            .andExpect(jsonPath("$.data.items").isEmpty());
    }

    @Test
    @DisplayName("대조 오류는 빈 목록이 아니라 실패 응답이다")
    void reviewFailureIsServerError() throws Exception {
        when(service.findActiveNotices(7L)).thenThrow(new IllegalStateException("대조 실패"));

        mvc.perform(get(URL))
            .andExpect(status().is5xxServerError())
            .andExpect(jsonPath("$.success").value(false));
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
