package com.oinkoink.domain.judgment.presentation;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.OffsetDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.judgment.application.NoticeJudgmentService;
import com.oinkoink.domain.judgment.application.NoticeVersionNotFoundException;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentFailureReason;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentResponse;
import com.oinkoink.domain.judgment.application.dto.response.TrackJudgment;
import com.oinkoink.domain.judgment.application.dto.response.TrackView;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeResult;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Rank;
import com.oinkoink.domain.judgment.infrastructure.client.dto.ScopeUnit;

/**
 * 주소·헤더·입력 검사와 응답 JSON 모양을 본다. DB 없이 웹 계층만 띄운다.
 */
@WebMvcTest(NoticeJudgmentController.class)
class NoticeJudgmentControllerTest {

    private static final String URL = "/api/notices/{noticeVersionId}/judgment";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private NoticeJudgmentService noticeJudgmentService;

    @Test
    void judgedResponseIsCamelCaseJson() throws Exception {
        TrackView view = new TrackView("지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인", "지원 가능 (3순위)",
            true, null, null, null, null, "부모 소득을 입력하면 2순위 가능 여부 확인");
        TrackJudgment track = new TrackJudgment("AT-M08-youth-general", "MATCH", "ELIGIBLE",
            new ScopeUnit("RANK", 3), null, new Rank("RANKED", 3, List.of("R-M08-10"), List.of()), List.of(), view);
        when(noticeJudgmentService.getNoticeJudgment("minsu", "NV-M08-1")).thenReturn(
            new NoticeJudgmentResponse("NV-M08-1", JudgmentStatus.JUDGED, null,
                new NoticeResult("ELIGIBLE", 1, 2, "AT-M08-youth-general"), "지원 가능 1 / 전체 2", List.of(track),
                List.of(), false, null, OffsetDateTime.parse("2026-10-26T12:00:00+09:00"), false));

        mockMvc.perform(get(URL, "NV-M08-1").header("X-User-Id", "minsu"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.noticeVersionId").value("NV-M08-1"))
            .andExpect(jsonPath("$.judgmentStatus").value("JUDGED"))
            .andExpect(jsonPath("$.notice.eligibleCount").value(1))
            .andExpect(jsonPath("$.notice.bestApplyTrackId").value("AT-M08-youth-general"))
            .andExpect(jsonPath("$.tracks[0].idStatus").value("MATCH"))
            .andExpect(jsonPath("$.tracks[0].rank.value").value(3))
            .andExpect(jsonPath("$.unitCountLabel").value("지원 가능 1 / 전체 2"))
            .andExpect(jsonPath("$.tracks[0].view.headline")
                .value("지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인"))
            .andExpect(jsonPath("$.tracks[0].view.rankCardOpen").value(true))
            .andExpect(jsonPath("$.previousResult").value(false))
            .andExpect(jsonPath("$.judgedAt").value("2026-10-26T12:00:00+09:00"))
            .andExpect(jsonPath("$.usesApplyDate").value(false));
    }

    @Test
    void failedJudgmentIsStillOk() throws Exception {
        when(noticeJudgmentService.getNoticeJudgment("minsu", "NV-M08-1")).thenReturn(
            NoticeJudgmentResponse.failed("NV-M08-1", JudgmentFailureReason.TIMEOUT));

        mockMvc.perform(get(URL, "NV-M08-1").header("X-User-Id", "minsu"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.judgmentStatus").value("FAILED"))
            .andExpect(jsonPath("$.failureReason").value("TIMEOUT"))
            .andExpect(jsonPath("$.notice").doesNotExist())
            .andExpect(jsonPath("$.tracks").doesNotExist());
        verify(noticeJudgmentService).getNoticeJudgment("minsu", "NV-M08-1");
    }

    @Test
    void unknownNoticeVersionIsNotFound() throws Exception {
        when(noticeJudgmentService.getNoticeJudgment("minsu", "NV-NONE-1"))
            .thenThrow(new NoticeVersionNotFoundException("NV-NONE-1"));

        mockMvc.perform(get(URL, "NV-NONE-1").header("X-User-Id", "minsu"))
            .andExpect(status().isNotFound());
    }

    @Test
    void missingUserHeaderIsBadRequest() throws Exception {
        mockMvc.perform(get(URL, "NV-M08-1"))
            .andExpect(status().isBadRequest());
        verifyNoInteractions(noticeJudgmentService);
    }

    @Test
    void userIdWithPathCharactersIsBadRequest() throws Exception {
        mockMvc.perform(get(URL, "NV-M08-1").header("X-User-Id", "../minsu"))
            .andExpect(status().isBadRequest());
        verifyNoInteractions(noticeJudgmentService);
    }

    @Test
    void malformedNoticeVersionIdIsBadRequest() throws Exception {
        mockMvc.perform(get(URL, "NV M08").header("X-User-Id", "minsu"))
            .andExpect(status().isBadRequest());
        verifyNoInteractions(noticeJudgmentService);
    }

}
