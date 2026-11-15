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
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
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
            .andExpect(jsonPath("$.data.bookmarkTotalCount").value(1))
            .andExpect(jsonPath("$.data.items[0].noticeId").value("N-M08"))
            .andExpect(jsonPath("$.data.items[0].bookmarked").value(true))
            .andExpect(jsonPath("$.data.items[0].totalUnits").value(23));
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", otherToken))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalCount").value(0))
            .andExpect(jsonPath("$.data.bookmarkTotalCount").value(0));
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
        mvc.perform(get("/api/notices")).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.bookmarkTotalCount").doesNotExist());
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

    @ParameterizedTest
    @CsvSource({"agency,SH", "displayType,HAPPY", "applicantType,STUDENT", "region,11000"})
    void filtersBeforePagingAndKeepsUnfilteredCount(String filter, String value) throws Exception {
        saveSampleBookmarks();
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token)
                .param(filter, value).param("size", "1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(1))
            .andExpect(jsonPath("$.data.bookmarkTotalCount").value(2))
            .andExpect(jsonPath("$.data.items[0].noticeId").value("N-SH428"))
            .andExpect(jsonPath("$.data.items[0].bookmarked").value(true))
            .andExpect(jsonPath("$.data.hasNext").value(false))
            .andExpect(jsonPath("$.data.regionUnknownCount").value(0))
            .andExpect(jsonPath("$.data.resultFilter.available").value(false));
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token)
                .param(filter, value).param("size", "1").param("page", "1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(1))
            .andExpect(jsonPath("$.data.bookmarkTotalCount").value(2))
            .andExpect(jsonPath("$.data.items").isEmpty());
    }

    @Test
    void combinesFilterAxesAndDistinguishesEmptyResultsFromNoBookmarks() throws Exception {
        saveSampleBookmarks();
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token)
                .param("agency", "SH").param("displayType", "PURCHASE"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(0))
            .andExpect(jsonPath("$.data.bookmarkTotalCount").value(2))
            .andExpect(jsonPath("$.data.items").isEmpty());
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token)
                .param("agency", "LH", "SH").param("displayType", "HAPPY", "PURCHASE")
                .param("applicantType", "YOUTH", "STUDENT").param("region", "11000", "50000")
                .param("receiptStatus", "UPCOMING", "OPEN", "CLOSED").param("size", "1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(2))
            .andExpect(jsonPath("$.data.bookmarkTotalCount").value(2))
            .andExpect(jsonPath("$.data.hasNext").value(true));
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", otherToken).param("agency", "SH"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(0))
            .andExpect(jsonPath("$.data.bookmarkTotalCount").value(0));
    }

    @Test
    void preservesSavedOrderAndExcludesHiddenNoticesFromBothCounts() throws Exception {
        saveSampleBookmarks();
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].noticeId").value("N-M08"))
            .andExpect(jsonPath("$.data.items[1].noticeId").value("N-SH428"));
        jdbc.sql("update housing.notice_bookmark set created_at = '2026-11-01T00:00:00Z'")
            .update();
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token))
            .andExpect(jsonPath("$.data.items[0].noticeId").value("N-SH428"));
        jdbc.sql("""
                update housing.notice set hidden_at = now(), hidden_reason = '테스트'
                where service_notice_id = 'N-SH428'
                """).update();
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(1))
            .andExpect(jsonPath("$.data.bookmarkTotalCount").value(1));
    }

    @ParameterizedTest
    @CsvSource({"receiptStatus,INVALID,INVALID_NOTICE_FILTER", "region,99999,INVALID_NOTICE_FILTER",
        "applicantType,GENERAL,INVALID_NOTICE_FILTER", "displayType,INVALID,INVALID_NOTICE_FILTER",
        "agency,INVALID,INVALID_NOTICE_FILTER", "page,-1,VALIDATION_FAILED", "size,0,VALIDATION_FAILED",
        "size,21,VALIDATION_FAILED"})
    void rejectsInvalidFiltersEvenWhenNoBookmarksExist(String filter, String value, String error) throws Exception {
        mvc.perform(get("/api/me/notice-bookmarks").header("Authorization", token).param(filter, value))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value(error));
    }

    private void saveSampleBookmarks() throws Exception {
        mvc.perform(put("/api/me/notices/N-M08/bookmark").header("Authorization", token))
            .andExpect(status().isOk());
        mvc.perform(put("/api/me/notices/N-SH428/bookmark").header("Authorization", token))
            .andExpect(status().isOk());
        // 공고 ID가 작은 제주 공고를 먼저 보이게 해 SQL 조회 순서에 기대지 않음을 확인한다.
        jdbc.sql("""
                update housing.notice_bookmark set created_at = case notice_id
                    when 900001 then timestamptz '2026-11-02T00:00:00Z'
                    else timestamptz '2026-11-01T00:00:00Z' end
                """).update();
    }

    private long createMember() {
        return jdbc.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, 'v1', clock_timestamp()) returning member_id
                """).param("subject", "bookmark-" + UUID.randomUUID()).query(Long.class).single();
    }
}
