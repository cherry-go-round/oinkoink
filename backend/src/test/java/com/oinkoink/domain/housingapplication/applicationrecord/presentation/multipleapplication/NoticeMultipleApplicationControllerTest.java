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

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.NoticeMultipleApplicationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse.FutureReserveImpact;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;

@WebMvcTest(NoticeMultipleApplicationController.class)
@AutoConfigureMockMvc(addFilters = false)
class NoticeMultipleApplicationControllerTest {
    private static final String URL = "/api/me/notices/{noticeId}/multiple-application-notices";

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private NoticeMultipleApplicationService service;

    @Test
    @DisplayName("인증 회원의 안내 목록과 전체 건수를 B14 필드로 내린다")
    void returnsNoticesOfAuthenticatedMember() throws Exception {
        when(service.findNotices(7L, "N-M08")).thenReturn(new MultipleApplicationGuidanceResponse(1, List.of(
            new Item(
                "1024",
                "dup-jeju",
                "DOC_SUBMITTED",
                Label.CURRENT_RESTRICTION,
                Wording.RESTRICTED,
                "N-OLD",
                "제주 청년매입",
                ReleaseEvent.ANNOUNCEMENT,
                LocalDate.of(2026, 12, 14),
                false,
                List.of("청년매입임대")))));

        mvc.perform(get(URL, "N-M08"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(1))
            .andExpect(jsonPath("$.data.items[0].applicationId").value("1024"))
            .andExpect(jsonPath("$.data.items[0].restrictionId").value("dup-jeju"))
            .andExpect(jsonPath("$.data.items[0].restrictionCode").value("DOC_SUBMITTED"))
            .andExpect(jsonPath("$.data.items[0].label").value("CURRENT_RESTRICTION"))
            .andExpect(jsonPath("$.data.items[0].wording").value("RESTRICTED"))
            .andExpect(jsonPath("$.data.items[0].sourceNoticeId").value("N-OLD"))
            .andExpect(jsonPath("$.data.items[0].sourceNoticeName").value("제주 청년매입"))
            .andExpect(jsonPath("$.data.items[0].releaseEvent").value("ANNOUNCEMENT"))
            .andExpect(jsonPath("$.data.items[0].releaseDate").value("2026-12-14"))
            .andExpect(jsonPath("$.data.items[0].regionCheckRequired").value(false))
            .andExpect(jsonPath("$.data.items[0].sameTypeNames[0]").value("청년매입임대"))
            .andExpect(jsonPath("$.data.items[0].affectedNoticeId").doesNotHaveJsonPath())
            .andExpect(jsonPath("$.data.items[0].message").doesNotExist());
    }

    @Test
    @DisplayName("건설형 예비 교체 안내의 근거·상대 공고 필드를 B14 JSON으로 내린다")
    void returnsReserveReplacementFields() throws Exception {
        when(service.findNotices(7L, "N-M08")).thenReturn(new MultipleApplicationGuidanceResponse(1, List.of(
            new Item("1024", "dup-m08", "RESERVE_REPLACED", Label.FUTURE_IMPACT,
                Wording.RESERVE_FUTURE_MAY_BE_REPLACED, "N-M08", "김제 국민임대", ReleaseEvent.STATUS_END, null,
                false, List.of(), "N-OLD", "서울 국민임대", null, "N-OLD", "서울 국민임대", null, null,
                new FutureReserveImpact("N-OLD", "서울 국민임대")))));

        mvc.perform(get(URL, "N-M08"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].restrictionCode").value("RESERVE_REPLACED"))
            .andExpect(jsonPath("$.data.items[0].label").value("FUTURE_IMPACT"))
            .andExpect(jsonPath("$.data.items[0].wording").value("RESERVE_FUTURE_MAY_BE_REPLACED"))
            .andExpect(jsonPath("$.data.items[0].sourceNoticeId").value("N-M08"))
            .andExpect(jsonPath("$.data.items[0].counterpartNoticeId").value("N-OLD"))
            .andExpect(jsonPath("$.data.items[0].counterpartNoticeName").value("서울 국민임대"))
            .andExpect(jsonPath("$.data.items[0].recordNoticeId").value("N-OLD"))
            .andExpect(jsonPath("$.data.items[0].affectedNoticeId").value("N-OLD"))
            .andExpect(jsonPath("$.data.items[0].affectedNoticeName").value("서울 국민임대"));
    }

    @Test
    @DisplayName("영향 공고가 미확정이면 B14에 null을 명시한다")
    void returnsNullAffectedNoticeForUndecidedOrder() throws Exception {
        when(service.findNotices(7L, "N-M08")).thenReturn(new MultipleApplicationGuidanceResponse(1, List.of(
            new Item("1024", "dup-m08", "RESERVE_REPLACED", Label.FUTURE_IMPACT,
                Wording.RESERVE_FUTURE_ONE_OF_TWO, "N-M08", "김제 국민임대", ReleaseEvent.STATUS_END, null,
                false, List.of(), "N-OLD", "서울 국민임대", null, "N-OLD", "서울 국민임대", null, null,
                new FutureReserveImpact(null, null)))));

        mvc.perform(get(URL, "N-M08"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].wording").value("RESERVE_FUTURE_ONE_OF_TWO"))
            .andExpect(jsonPath("$.data.items[0].affectedNoticeId").hasJsonPath())
            .andExpect(jsonPath("$.data.items[0].affectedNoticeId").value(org.hamcrest.Matchers.nullValue()))
            .andExpect(jsonPath("$.data.items[0].affectedNoticeName").hasJsonPath())
            .andExpect(jsonPath("$.data.items[0].affectedNoticeName").value(org.hamcrest.Matchers.nullValue()));
    }

    @Test
    @DisplayName("안내가 없으면 200과 건수 0, 빈 목록이다")
    void noNoticesIsEmptyList() throws Exception {
        when(service.findNotices(7L, "N-M08")).thenReturn(new MultipleApplicationGuidanceResponse(0, List.of()));

        mvc.perform(get(URL, "N-M08"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(0))
            .andExpect(jsonPath("$.data.items").isArray())
            .andExpect(jsonPath("$.data.items").isEmpty());
    }

    @Test
    @DisplayName("없는 공고는 404 NOTICE_NOT_FOUND다")
    void unknownNoticeIsNotFound() throws Exception {
        when(service.findNotices(7L, "N-NONE")).thenThrow(new NoticeDetailNotFoundException("N-NONE"));

        mvc.perform(get(URL, "N-NONE"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
    }

    @Test
    @DisplayName("대조 오류는 빈 목록이 아니라 실패 응답이다")
    void reviewFailureIsServerError() throws Exception {
        when(service.findNotices(7L, "N-M08")).thenThrow(new IllegalStateException("대조 실패"));

        mvc.perform(get(URL, "N-M08"))
            .andExpect(status().is5xxServerError())
            .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("형식이 틀린 공고 ID는 서비스를 부르지 않고 400이다")
    void malformedNoticeIdIsBadRequest() throws Exception {
        mvc.perform(get(URL, "bad id!")).andExpect(status().isBadRequest());
        verifyNoInteractions(service);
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
