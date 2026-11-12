package com.oinkoink.domain.notice.bookmark.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class NoticeBookmarkIntegrationTest {
    @Autowired private MockMvc mvc;
    @Autowired private JdbcClient jdbc;
    @Autowired private JwtProvider jwtProvider;
    @MockitoBean private NoticeJudgmentPort judgments;
    private String token;
    private String otherToken;

    @BeforeEach
    void setUp() {
        token = "Bearer " + jwtProvider.issueAccessToken(createMember());
        otherToken = "Bearer " + jwtProvider.issueAccessToken(createMember());
        when(judgments.findJudgments(anyLong(), anyList())).thenReturn(List.of());
    }

    @Test
    void savesAndDeletesIdempotentlyAndIsolatesMembers() throws Exception {
        String path = "/api/me/notices/N-M08/bookmark";
        mvc.perform(put(path).header("Authorization", token)).andExpect(status().isOk());
        mvc.perform(put(path).header("Authorization", token)).andExpect(status().isOk());
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalCount").value(1))
            .andExpect(jsonPath("$.data.items[0].noticeId").value("N-M08"))
            .andExpect(jsonPath("$.data.items[0].bookmarked").value(true))
            .andExpect(jsonPath("$.data.items[0].totalUnits").value(23));
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", otherToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalCount").value(0));
        mvc.perform(get("/api/notices/N-M08").header("Authorization", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.bookmarked").value(true));
        mvc.perform(get("/api/notices/N-M08"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.bookmarked").value(false));
        mvc.perform(delete(path).header("Authorization", token)).andExpect(status().isOk());
        mvc.perform(delete(path).header("Authorization", token)).andExpect(status().isOk());
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token))
            .andExpect(jsonPath("$.data.totalCount").value(0));
    }

    @Test
    void pageAndSecurityAndMissingNotice() throws Exception {
        mvc.perform(put("/api/me/notices/N-M08/bookmark")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/me/notices/N-M08/bookmark")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/me/notice-bookmarks")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/notices")).andExpect(status().isOk());
        mvc.perform(get("/api/notices/count")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/notices/N-M08/recruit-units")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/me/notices/N-NONE/bookmark").header("Authorization", token))
            .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
        mvc.perform(delete("/api/me/notices/N-NONE/bookmark").header("Authorization", token))
            .andExpect(status().isNotFound());
        mvc.perform(put("/api/me/notices/N-M08/bookmark").header("Authorization", token));
        mvc.perform(put("/api/me/notices/N-SH428/bookmark").header("Authorization", token));
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token).param("size", "1"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalCount").value(2))
            .andExpect(jsonPath("$.data.hasNext").value(true));
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token).param("size", "1")
                .param("page", "2"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.items").isEmpty());
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token).param("size", "21"))
            .andExpect(status().isBadRequest());
        assertThat(jdbc.sql("select count(*) from housing.notice_bookmark").query(Long.class).single())
            .isGreaterThanOrEqualTo(2);
    }

    private long createMember() {
        return jdbc.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, 'v1', clock_timestamp()) returning member_id
                """).param("subject", "bookmark-" + UUID.randomUUID()).query(Long.class).single();
    }
}
