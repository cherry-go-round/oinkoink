package com.oinkoink.domain.housingapplication.applicationrecord.presentation;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationNoticeSearchService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ApplicationNoticeSearchResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ApplicationNoticeSearchResponse.Item;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.Region;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.RegionSummary;

@WebMvcTest(ApplicationNoticeSearchController.class)
@AutoConfigureMockMvc(addFilters = false)
class ApplicationNoticeSearchControllerTest {

    private static final String PATH = "/api/me/housing-applications/notice-search";

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private ApplicationNoticeSearchService service;

    @BeforeEach
    void authenticate() {
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(7L, null, List.of()));
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void returnsB8ShapeWithDefaultPage() throws Exception {
        var item = new Item("N-M08", "제주 청년 매입임대", "LH",
            new RegionSummary(false, new Region("제주", "제주시"), 0), LocalDate.of(2026, 10, 2), false, 1);
        when(service.findNotices(7L, " 제주 ", 0, 20))
            .thenReturn(new ApplicationNoticeSearchResponse(0, 20, false, 1, List.of(item)));
        mvc.perform(get(PATH).param("q", " 제주 "))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.page").value(0))
            .andExpect(jsonPath("$.data.size").value(20))
            .andExpect(jsonPath("$.data.hasNext").value(false))
            .andExpect(jsonPath("$.data.totalCount").value(1))
            .andExpect(jsonPath("$.data.items[0].noticeId").value("N-M08"))
            .andExpect(jsonPath("$.data.items[0].agency").value("LH"))
            .andExpect(jsonPath("$.data.items[0].region.first.district").value("제주시"))
            .andExpect(jsonPath("$.data.items[0].region.otherCount").value(0))
            .andExpect(jsonPath("$.data.items[0].noticeDate").value("2026-10-02"))
            .andExpect(jsonPath("$.data.items[0].canceled").value(false))
            .andExpect(jsonPath("$.data.items[0].recordedCount").value(1));
    }

    @Test
    void passesRequestedPage() throws Exception {
        when(service.findNotices(anyLong(), anyString(), anyInt(), anyInt()))
            .thenReturn(new ApplicationNoticeSearchResponse(2, 5, false, 0, List.of()));
        mvc.perform(get(PATH).param("q", "LH").param("page", "2").param("size", "5"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items").isEmpty());
        verify(service).findNotices(eq(7L), eq("LH"), eq(2), eq(5));
    }

    @ParameterizedTest
    @CsvSource(value = {"'',0,20", "'  ',0,20", "LH,0,21", "LH,0,0", "LH,-1,20"}, nullValues = "null")
    void invalidInputIsValidationFailedBeforeService(String keyword, String page, String size) throws Exception {
        mvc.perform(get(PATH).param("q", keyword).param("page", page).param("size", size))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        verifyNoInteractions(service);
    }

    @Test
    void missingKeywordIsValidationFailed() throws Exception {
        mvc.perform(get(PATH))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        verifyNoInteractions(service);
    }
}
