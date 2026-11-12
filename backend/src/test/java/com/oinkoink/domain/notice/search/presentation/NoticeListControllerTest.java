package com.oinkoink.domain.notice.search.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.OffsetDateTime;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.notice.detail.application.exception.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.search.application.NoticeListService;
import com.oinkoink.domain.notice.search.application.dto.request.NoticeSearchServiceRequest;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeCountResponse;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse;

@WebMvcTest(NoticeListController.class)
@AutoConfigureMockMvc(addFilters = false)
class NoticeListControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private NoticeListService service;

    @Test
    void bindsFeFiltersAndUsesTokenMemberDespiteProfileHeader() throws Exception {
        when(service.findPage(any(), eq(7L))).thenReturn(emptyResponse());
        mvc.perform(get("/api/notices").param("region", "서울 강남구", "경기 구리시")
                .param("receiptStatus", "OPEN").param("page", "2").param("size", "10")
                .header("X-User-Id", "other-member"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data.items").isArray());
        ArgumentCaptor<NoticeSearchServiceRequest> query = ArgumentCaptor.forClass(NoticeSearchServiceRequest.class);
        verify(service).findPage(query.capture(), eq(7L));
        assertThat(query.getValue().regions()).containsExactly("서울 강남구", "경기 구리시");
        assertThat(query.getValue().statuses()).containsExactly("RECEIVING");
        assertThat(query.getValue().size()).isEqualTo(10);
        assertThat(query.getValue().page()).isEqualTo(2);
        assertThat(query.getValue().includeClosed()).isFalse();
    }

    @Test
    void negativePageIsRejectedBeforeService() throws Exception {
        mvc.perform(get("/api/notices").param("page", "-1"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.success").value(false));
        verifyNoInteractions(service);
    }

    @Test
    void invalidRegionalContractIsSafeBadRequest() throws Exception {
        when(service.findPage(any(), eq(7L))).thenThrow(new InvalidNoticeFilterException());
        mvc.perform(get("/api/notices").param("region", "wrong"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_NOTICE_FILTER"));
    }

    @Test
    void excessiveSizeIsRejectedBeforeService() throws Exception {
        mvc.perform(get("/api/notices").param("size", "21"))
            .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test
    void countUsesSameFiltersAndMember() throws Exception {
        when(service.countNotices(any(), eq(7L))).thenReturn(new NoticeCountResponse(24));
        mvc.perform(get("/api/notices/count").param("receiptStatus", "CLOSED").param("result", "NO_RESULT"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalCount").value(24));
        ArgumentCaptor<NoticeSearchServiceRequest> query = ArgumentCaptor.forClass(NoticeSearchServiceRequest.class);
        verify(service).countNotices(query.capture(), eq(7L));
        assertThat(query.getValue().results()).containsExactly("NO_RESULT");
        assertThat(query.getValue().includeClosed()).isTrue();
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

    private static NoticePageResponse emptyResponse() {
        return new NoticePageResponse(OffsetDateTime.parse("2026-11-02T12:00:00+09:00"), 0, 20, false,
            0, 0, new NoticePageResponse.ResultFilter(false, "NOT_EVALUATED"), List.of());
    }
}
