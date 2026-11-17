package com.oinkoink.domain.notice.document.presentation;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.OffsetDateTime;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.notice.detail.application.dto.response.NoticeFloorPlansResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeFloorPlansResponse.FloorPlanItem;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceService;
import com.oinkoink.domain.notice.document.application.NoticeFileService;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.domain.notice.document.application.dto.response.FileAccessResponse;
import com.oinkoink.domain.notice.document.application.exception.EvidenceSubjectNotFoundException;
import com.oinkoink.domain.notice.document.application.exception.InvalidEvidenceSubjectException;
import com.oinkoink.domain.notice.document.application.exception.NoticeFileNotFoundException;

/**
 * A8·A9·A10(-301)의 주소·쿼리 이름·오류 코드·JSON 모양. 웹 계층만 띄운다.
 */
@WebMvcTest(NoticeEvidenceController.class)
@AutoConfigureMockMvc(addFilters = false)
class NoticeEvidenceControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private NoticeFileService fileService;

    @MockitoBean
    private NoticeEvidenceService evidenceService;

    @BeforeEach
    void signIn() {
        SecurityContextHolder.getContext()
            .setAuthentication(new UsernamePasswordAuthenticationToken(42L, null, List.of()));
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void fileAccessShowsSignedUrlAndUnknownFileIsNotFound() throws Exception {
        when(fileService.getFileAccess("DOC-1")).thenReturn(new FileAccessResponse("DOC-1", "PDF_VIEWER", true,
            "https://bucket/raw/a.pdf?X-Amz-Signature=x", OffsetDateTime.parse("2026-11-03T10:05:00+09:00"), null,
            "https://apply.lh.or.kr"));
        when(fileService.getFileAccess("DOC-none")).thenThrow(new NoticeFileNotFoundException("DOC-none"));

        mockMvc.perform(get("/api/files/{fileId}/access", "DOC-1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.available").value(true))
            .andExpect(jsonPath("$.data.url").value("https://bucket/raw/a.pdf?X-Amz-Signature=x"))
            .andExpect(jsonPath("$.data.sourceUrl").value("https://apply.lh.or.kr"));
        mockMvc.perform(get("/api/files/{fileId}/access", "DOC-none"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("FILE_NOT_FOUND"));
    }

    @Test
    void floorPlansShowSourceAndSignedImageAndUnknownNoticeIsNotFound() throws Exception {
        when(fileService.getFloorPlans("N-1")).thenReturn(new NoticeFloorPlansResponse("N-1", List.of(
            new FloorPlanItem("DOC-a", "31A(청년)", "정선사북 행복주택", 0, "31A", "31A.jpg", "LH청약플러스",
                "https://apply.lh.or.kr/upload/a.jpg", "https://bucket/raw/a.jpg?X-Amz-Signature=x",
                OffsetDateTime.parse("2026-11-10T10:05:00+09:00")))));
        when(fileService.getFloorPlans("N-none")).thenThrow(new NoticeDetailNotFoundException("N-none"));

        mockMvc.perform(get("/api/notices/{noticeId}/floor-plans", "N-1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.floorPlans[0].houseType").value("31A(청년)"))
            .andExpect(jsonPath("$.data.floorPlans[0].complexName").value("정선사북 행복주택"))
            .andExpect(jsonPath("$.data.floorPlans[0].houseTypeKey").value("31A"))
            .andExpect(jsonPath("$.data.floorPlans[0].sourceName").value("LH청약플러스"))
            .andExpect(jsonPath("$.data.floorPlans[0].imageUrl").value("https://bucket/raw/a.jpg?X-Amz-Signature=x"));
        mockMvc.perform(get("/api/notices/{noticeId}/floor-plans", "N-none"))
            .andExpect(status().isNotFound());
    }

    @Test
    void noticeEvidencesMapSubjectErrors() throws Exception {
        when(evidenceService.getNoticeEvidences("N-1", "TRACK", "AT-1"))
            .thenReturn(new EvidencesResponse(null, false, List.of()));
        when(evidenceService.getNoticeEvidences("N-1", "", null)).thenThrow(new InvalidEvidenceSubjectException(""));
        when(evidenceService.getNoticeEvidences("N-1", "TRACK", "AT-none"))
            .thenThrow(new EvidenceSubjectNotFoundException("TRACK", "AT-none"));

        mockMvc.perform(get("/api/notices/{noticeId}/evidences", "N-1")
                .param("subjectType", "TRACK").param("subjectId", "AT-1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.isPreviousNotice").value(false));
        mockMvc.perform(get("/api/notices/{noticeId}/evidences", "N-1"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("INVALID_SUBJECT"));
        mockMvc.perform(get("/api/notices/{noticeId}/evidences", "N-1")
                .param("subjectType", "TRACK").param("subjectId", "AT-none"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("SUBJECT_NOT_FOUND"));
    }

    @Test
    void duplicateRestrictionSubjectPassesHttpValidation() throws Exception {
        when(evidenceService.getNoticeEvidences("N-M08", "DUPLICATE_RESTRICTION", "DX-M08-01"))
            .thenReturn(new EvidencesResponse(null, false, List.of()));

        mockMvc.perform(get("/api/notices/{noticeId}/evidences", "N-M08")
                .param("subjectType", "DUPLICATE_RESTRICTION").param("subjectId", "DX-M08-01"))
            .andExpect(status().isOk());
    }

    @Test
    void documentRequirementSubjectPassesHttpValidation() throws Exception {
        when(evidenceService.getNoticeEvidences("N-M08", "DOCUMENT_REQUIREMENT", "DR-84deafc3-DOC-B29-01"))
            .thenReturn(new EvidencesResponse(null, false, List.of()));

        mockMvc.perform(get("/api/notices/{noticeId}/evidences", "N-M08")
                .param("subjectType", "DOCUMENT_REQUIREMENT").param("subjectId", "DR-84deafc3-DOC-B29-01"))
            .andExpect(status().isOk());
    }
}
