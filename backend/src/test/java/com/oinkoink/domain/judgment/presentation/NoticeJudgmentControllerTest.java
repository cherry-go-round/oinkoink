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
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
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
// Security 도입(-166) 후 이 슬라이스는 컨트롤러 계약만 본다. 인증 동작은 SecurityConfigTest에서 전체 컨텍스트로 확인한다
@WebMvcTest(NoticeJudgmentController.class)
@AutoConfigureMockMvc(addFilters = false)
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
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.error").doesNotExist())
            .andExpect(jsonPath("$.data.noticeVersionId").value("NV-M08-1"))
            .andExpect(jsonPath("$.data.judgmentStatus").value("JUDGED"))
            .andExpect(jsonPath("$.data.notice.eligibleCount").value(1))
            .andExpect(jsonPath("$.data.notice.bestApplyTrackId").value("AT-M08-youth-general"))
            .andExpect(jsonPath("$.data.tracks[0].idStatus").value("MATCH"))
            .andExpect(jsonPath("$.data.tracks[0].rank.value").value(3))
            .andExpect(jsonPath("$.data.unitCountLabel").value("지원 가능 1 / 전체 2"))
            .andExpect(jsonPath("$.data.tracks[0].view.headline")
                .value("지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인"))
            .andExpect(jsonPath("$.data.tracks[0].view.rankCardOpen").value(true))
            .andExpect(jsonPath("$.data.previousResult").value(false))
            .andExpect(jsonPath("$.data.judgedAt").value("2026-10-26T12:00:00+09:00"))
            .andExpect(jsonPath("$.data.usesApplyDate").value(false));
    }

    @Test
    void failedJudgmentIsStillOk() throws Exception {
        when(noticeJudgmentService.getNoticeJudgment("minsu", "NV-M08-1")).thenReturn(
            NoticeJudgmentResponse.failed("NV-M08-1", JudgmentFailureReason.TIMEOUT));

        mockMvc.perform(get(URL, "NV-M08-1").header("X-User-Id", "minsu"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.judgmentStatus").value("FAILED"))
            .andExpect(jsonPath("$.data.failureReason").value("TIMEOUT"))
            .andExpect(jsonPath("$.data.notice").doesNotExist())
            .andExpect(jsonPath("$.data.tracks").doesNotExist());
        verify(noticeJudgmentService).getNoticeJudgment("minsu", "NV-M08-1");
    }

    @Test
    void unknownNoticeVersionIsNotFound() throws Exception {
        when(noticeJudgmentService.getNoticeJudgment("minsu", "NV-NONE-1"))
            .thenThrow(new NoticeVersionNotFoundException("NV-NONE-1"));

        mockMvc.perform(get(URL, "NV-NONE-1").header("X-User-Id", "minsu"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("NOTICE_VERSION_NOT_FOUND"))
            .andExpect(jsonPath("$.error.message").value("공고 버전이 없습니다."))
            .andExpect(jsonPath("$.data").doesNotExist());
    }

    @Test
    void missingUserHeaderIsBadRequest() throws Exception {
        mockMvc.perform(get(URL, "NV-M08-1"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("MISSING_REQUIRED_HEADER"));
        verifyNoInteractions(noticeJudgmentService);
    }

    @Test
    void userIdWithPathCharactersIsBadRequest() throws Exception {
        mockMvc.perform(get(URL, "NV-M08-1").header("X-User-Id", "../minsu"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
            .andExpect(jsonPath("$.error.errors[0].field").value("userId"))
            .andExpect(jsonPath("$.error.errors[0].message").value("입력 형식이 올바르지 않습니다."));
        verifyNoInteractions(noticeJudgmentService);
    }

    @Test
    void malformedNoticeVersionIdIsBadRequest() throws Exception {
        mockMvc.perform(get(URL, "NV M08").header("X-User-Id", "minsu"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        verifyNoInteractions(noticeJudgmentService);
    }

}
