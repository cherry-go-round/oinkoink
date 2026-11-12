package com.oinkoink.domain.judgment.assessment.presentation;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.oinkoink.domain.judgment.assessment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentFailureReason;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.BlockingCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Comparison;
import com.oinkoink.domain.judgment.assessment.application.dto.response.DefaultTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Freshness;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.assessment.application.dto.response.TrackResult;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.exception.MemberNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.exception.NoticeNotFoundException;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackService;
import com.oinkoink.domain.judgment.noticeanswer.application.dto.response.MyTrackResponse;
import com.oinkoink.domain.judgment.noticeanswer.application.exception.TrackNotAvailableException;
import com.oinkoink.domain.judgment.noticeanswer.application.exception.TrackNotFoundException;

/**
 * A1·A2(-355)·A6(-358)의 주소·오류 코드·응답 JSON 모양을 본다. DB 없이 웹 계층만 띄운다.
 * 인증 필터는 끄고 인증 결과(회원 id)만 보안 컨텍스트에 넣는다. 토큰 없음 401은 SecurityConfigTest가 본다.
 */
@WebMvcTest(NoticeAssessmentController.class)
@AutoConfigureMockMvc(addFilters = false)
class NoticeAssessmentControllerTest {

    private static final String URL = "/api/me/notices/{noticeId}/assessment";
    private static final String MY_TRACK_URL = "/api/me/notices/{noticeId}/my-track";
    private static final long MEMBER_ID = 42L;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private NoticeAssessmentService noticeAssessmentService;

    @MockitoBean
    private MyTrackService myTrackService;

    @BeforeEach
    void signIn() {
        SecurityContextHolder.getContext()
            .setAuthentication(new UsernamePasswordAuthenticationToken(MEMBER_ID, null, List.of()));
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void judgedResponseFollowsSpecShape() throws Exception {
        Comparison comparison = new Comparison("study_work_status", null,
            new Comparison.Threshold("in", List.of("UNIVERSITY"), null,
                new Comparison.Ref("LT-1", Map.of("householdSize", 3), "표")),
            "EMPLOYED", new Comparison.BaseDate("NOTICE_DATE", LocalDate.of(2026, 8, 28)));
        AssessmentTrack track = new AssessmentTrack("AT-1", "STUDENT", "GENERAL", "NO_MATCH", "INELIGIBLE",
            new AssessmentTrack.TrackRank("NONE", null), null, 0, 1, false, "7:AT-1",
            new TrackResult("HOUSE", null, List.of(new BlockingCondition("TYPE:AT-1", "STUDENT", "대학생", "대학생",
                "SELF", comparison)), null));
        when(noticeAssessmentService.createAssessment(MEMBER_ID, "N-M08")).thenReturn(new AssessmentResponse(
            JudgmentStatus.JUDGED, Freshness.CURRENT, null, null,
            new DefaultTrack("AT-1", DefaultTrack.Source.ALL), List.of(track)));

        mockMvc.perform(post(URL, "N-M08"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data.assessmentState").value("JUDGED"))
            .andExpect(jsonPath("$.data.freshness").value("CURRENT"))
            .andExpect(jsonPath("$.data.defaultTrack.source").value("ALL"))
            .andExpect(jsonPath("$.data.tracks[0].isMyTrack").value(false))
            .andExpect(jsonPath("$.data.tracks[0].assessmentId").value("7:AT-1"))
            .andExpect(jsonPath("$.data.tracks[0].trackResult.applyUnit").value("HOUSE"))
            .andExpect(jsonPath("$.data.tracks[0].trackResult.blockingConditions[0].itemCode").value("STUDENT"))
            .andExpect(jsonPath("$.data.tracks[0].trackResult.blockingConditions[0].comparison.threshold.op")
                .value("in"))
            .andExpect(jsonPath(
                "$.data.tracks[0].trackResult.blockingConditions[0].comparison.threshold.ref.axes.householdSize")
                .value(3))
            .andExpect(jsonPath("$.data.tracks[0].trackResult.blockingConditions[0].comparison.baseDate.date")
                .value("2026-08-28"));
    }

    @Test
    void failedResponseIsOkWithReason() throws Exception {
        when(noticeAssessmentService.createAssessment(MEMBER_ID, "N-M08")).thenReturn(new AssessmentResponse(
            JudgmentStatus.FAILED, Freshness.CURRENT, null, AssessmentFailureReason.ANALYSIS_FAILED, null,
            List.of()));

        mockMvc.perform(post(URL, "N-M08"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.assessmentState").value("FAILED"))
            .andExpect(jsonPath("$.data.failureReason").value("ANALYSIS_FAILED"))
            .andExpect(jsonPath("$.data.tracks").isEmpty());
    }

    @Test
    void missingAssessmentIsNotFoundWithCode() throws Exception {
        when(noticeAssessmentService.getAssessment(MEMBER_ID, "N-M08"))
            .thenThrow(new AssessmentNotFoundException("N-M08"));

        mockMvc.perform(get(URL, "N-M08"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("ASSESSMENT_NOT_FOUND"));
    }

    @Test
    void unknownNoticeIsNotFoundWithCode() throws Exception {
        when(noticeAssessmentService.getAssessment(MEMBER_ID, "N-NONE"))
            .thenThrow(new NoticeNotFoundException("N-NONE"));

        mockMvc.perform(get(URL, "N-NONE"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
    }

    @Test
    void malformedNoticeIdIsBadRequest() throws Exception {
        mockMvc.perform(get(URL, "N M08"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void myTrackResponseFollowsSpecShape() throws Exception {
        when(myTrackService.updateMyTrack(MEMBER_ID, "N-M08", "AT-1")).thenReturn(new MyTrackResponse("AT-1", true));

        mockMvc.perform(putMyTrack("{\"trackId\":\"AT-1\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.trackId").value("AT-1"))
            .andExpect(jsonPath("$.data.isMyTrack").value(true));
    }

    @Test
    void myTrackErrorsUseSpecCodes() throws Exception {
        when(myTrackService.updateMyTrack(MEMBER_ID, "N-M08", "AT-OLD"))
            .thenThrow(new TrackNotAvailableException("N-M08", "AT-OLD"));
        when(myTrackService.updateMyTrack(MEMBER_ID, "N-M08", "AT-NONE"))
            .thenThrow(new TrackNotFoundException("N-M08", "AT-NONE"));
        when(myTrackService.updateMyTrack(MEMBER_ID, "N-M08", "AT-1"))
            .thenThrow(new MemberNotFoundException(MEMBER_ID));

        mockMvc.perform(putMyTrack("{\"trackId\":\"AT-OLD\"}"))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("TRACK_NOT_AVAILABLE"));
        mockMvc.perform(putMyTrack("{\"trackId\":\"AT-NONE\"}"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"))
            .andExpect(jsonPath("$.error.message").value("공고에 없는 신청 구분입니다."));
        mockMvc.perform(putMyTrack("{\"trackId\":\"AT-1\"}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
    }

    @Test
    void missingOrMalformedTrackIdIsBadRequest() throws Exception {
        mockMvc.perform(putMyTrack("{}"))
            .andExpect(status().isBadRequest());
        mockMvc.perform(putMyTrack("{\"trackId\":\"AT 1\"}"))
            .andExpect(status().isBadRequest());
    }

    private static MockHttpServletRequestBuilder putMyTrack(String body) {
        return put(MY_TRACK_URL, "N-M08").contentType(MediaType.APPLICATION_JSON).content(body);
    }
}
