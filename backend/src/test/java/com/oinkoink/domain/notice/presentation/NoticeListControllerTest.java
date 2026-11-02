package com.oinkoink.domain.notice.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.notice.application.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.application.NoticeListResponse;
import com.oinkoink.domain.notice.application.NoticeListResponse.FilterContext;
import com.oinkoink.domain.notice.application.NoticeListService;
import com.oinkoink.domain.notice.application.NoticeSearchQuery;

@WebMvcTest(NoticeListController.class)
@AutoConfigureMockMvc(addFilters = false)
class NoticeListControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private NoticeListService service;

    @Test
    void bindsOptionalFiltersAndAnonymousRequestWithCommonEnvelope() throws Exception {
        when(service.findNotices(any(), isNull())).thenReturn(emptyResponse());
        mvc.perform(get("/api/notices").param("regions", "11000", "41110").param("page", "2"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data.items").isArray());
        ArgumentCaptor<NoticeSearchQuery> query = ArgumentCaptor.forClass(NoticeSearchQuery.class);
        verify(service).findNotices(query.capture(), isNull());
        assertThat(query.getValue().regions()).containsExactly("11000", "41110");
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
        when(service.findNotices(any(), isNull())).thenThrow(new InvalidNoticeFilterException());
        mvc.perform(get("/api/notices").param("regions", "wrong"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_NOTICE_FILTER"));
    }

    @Test
    void profileHeaderCannotContainPathTraversal() throws Exception {
        mvc.perform(get("/api/notices").header("X-User-Id", "../minsu"))
            .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    private static NoticeListResponse emptyResponse() {
        return new NoticeListResponse(List.of(), 0, 20, 0, false, 0, "NOT_EVALUATED", false,
            "프로필을 등록하면 쓸 수 있어요", new FilterContext(List.of(), List.of()));
    }
}
