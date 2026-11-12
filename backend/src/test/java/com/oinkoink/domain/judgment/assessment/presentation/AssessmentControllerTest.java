package com.oinkoink.domain.judgment.assessment.presentation;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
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

import com.oinkoink.domain.judgment.assessment.application.AssessmentConditionService;
import com.oinkoink.domain.judgment.assessment.application.AssessmentEvidenceService;
import com.oinkoink.domain.judgment.assessment.application.AssessmentRankingService;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Comparison;
import com.oinkoink.domain.judgment.assessment.application.dto.response.ConditionsResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.LinkAction;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentRecordNotFoundException;
import com.oinkoink.domain.judgment.directcheck.application.DirectCheckService;
import com.oinkoink.domain.judgment.directcheck.application.dto.response.DirectCheckResponse;
import com.oinkoink.domain.judgment.directcheck.application.exception.DirectCheckNotFoundException;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.domain.notice.document.application.exception.EvidenceSubjectNotFoundException;
import com.oinkoink.domain.notice.document.application.exception.InvalidEvidenceSubjectException;

/**
 * A3(-251)·A4(-356)·A7(-301)·A31·A32(-665)의 주소·오류 코드·응답 JSON 모양을 본다. DB 없이 웹 계층만 띄운다.
 * 인증 필터는 끄고 인증 결과(회원 id)만 보안 컨텍스트에 넣는다.
 */
@WebMvcTest(AssessmentController.class)
@AutoConfigureMockMvc(addFilters = false)
class AssessmentControllerTest {

    private static final String URL = "/api/me/assessments/{assessmentId}/conditions";
    private static final String DIRECT_CHECK_URL = "/api/me/assessments/{assessmentId}/direct-checks/{conditionId}";
    private static final long MEMBER_ID = 42L;
    private static final String ID = "7:AT-1";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AssessmentConditionService assessmentConditionService;

    @MockitoBean
    private AssessmentRankingService assessmentRankingService;

    @MockitoBean
    private AssessmentEvidenceService assessmentEvidenceService;

    @MockitoBean
    private DirectCheckService directCheckService;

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
    void conditionsFollowSpecShape() throws Exception {
        AssessmentCondition condition = new AssessmentCondition("R-9", new AssessmentCondition.Scope("RANK", 2),
            "INCOME_ASSET", "2순위 신청자", "소득·자산", "HOUSEHOLD", "NEEDS_INPUT", "FIELD_MISSING", null,
            List.of(new Comparison.Part("monthly_income", "sum",
                new Comparison.Threshold("<=", 8168429, "KRW/month", null), null, "NEEDS_INPUT")),
            List.of(new AssessmentCondition.CauseMember("M1", "PARENT")),
            List.of(new AssessmentCondition.MissingField("monthly_income", "PARENT")), List.of("INPUT_BASED"),
            LinkAction.input(), null, 1, null);
        when(assessmentConditionService.getConditions(MEMBER_ID, ID)).thenReturn(new ConditionsResponse(ID,
            new ConditionsResponse.Basis(LocalDate.of(2026, 10, 2), false,
                List.of(new Comparison.BaseDate("NOTICE_DATE", LocalDate.of(2026, 10, 2))), false, null, null),
            List.of(new ConditionsResponse.RankGroup(3, "ELIGIBLE", true)), List.of(condition),
            List.of(new ConditionsResponse.PostApplyCondition("R-20", "HOUSING", "무주택 유지", 1))));

        mockMvc.perform(get(URL, ID))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.assessmentId").value(ID))
            .andExpect(jsonPath("$.data.basis.noticeDate").value("2026-10-02"))
            .andExpect(jsonPath("$.data.basis.correctionApplied").value(false))
            .andExpect(jsonPath("$.data.basis.baseDates[0].kind").value("NOTICE_DATE"))
            .andExpect(jsonPath("$.data.rankGroups[0].isBest").value(true))
            .andExpect(jsonPath("$.data.conditions[0].scope.kind").value("RANK"))
            .andExpect(jsonPath("$.data.conditions[0].scope.rank").value(2))
            .andExpect(jsonPath("$.data.conditions[0].parts[0].aggregate").value("sum"))
            .andExpect(jsonPath("$.data.conditions[0].causeMembers[0].relation").value("PARENT"))
            .andExpect(jsonPath("$.data.conditions[0].missingFields[0].field").value("monthly_income"))
            .andExpect(jsonPath("$.data.conditions[0].linkAction.type").value("INPUT"))
            .andExpect(jsonPath("$.data.conditions[0].evidenceCount").value(1))
            .andExpect(jsonPath("$.data.conditions[0].checked").isEmpty())
            .andExpect(jsonPath("$.data.postApplyConditions[0].conditionId").value("R-20"));
    }

    @Test
    void directCheckIsSavedAndRemovedByCondition() throws Exception {
        when(directCheckService.checkCondition(MEMBER_ID, ID, "R-15"))
            .thenReturn(new DirectCheckResponse("R-15", true));
        when(directCheckService.uncheckCondition(MEMBER_ID, ID, "R-15"))
            .thenReturn(new DirectCheckResponse("R-15", false));

        mockMvc.perform(put(DIRECT_CHECK_URL, ID, "R-15"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.conditionId").value("R-15"))
            .andExpect(jsonPath("$.data.checked").value(true));
        mockMvc.perform(delete(DIRECT_CHECK_URL, ID, "R-15"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.checked").value(false));
    }

    @Test
    void directCheckErrorsKeepCodes() throws Exception {
        when(directCheckService.checkCondition(MEMBER_ID, ID, "R-1"))
            .thenThrow(new DirectCheckNotFoundException(ID, "R-1"));
        when(directCheckService.uncheckCondition(MEMBER_ID, ID, "R-15"))
            .thenThrow(new AssessmentRecordNotFoundException(ID));

        mockMvc.perform(put(DIRECT_CHECK_URL, ID, "R-1"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("SUBJECT_NOT_FOUND"));
        mockMvc.perform(delete(DIRECT_CHECK_URL, ID, "R-15"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("ASSESSMENT_RECORD_NOT_FOUND"));
        mockMvc.perform(put(DIRECT_CHECK_URL, ID, "R 1"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void rankingFollowsSpecShape() throws Exception {
        when(assessmentRankingService.getRanking(MEMBER_ID, ID)).thenReturn(new RankingResponse(ID,
            new RankingResponse.Rank("RANKED", 3,
                List.of(new RankingResponse.BasisCondition("R-10", "INCOME", "본인 소득")),
                List.of(new RankingResponse.PendingHigherRank(2,
                    List.of(new AssessmentCondition.MissingField("monthly_income", "PARENT")))), 3),
            null));

        mockMvc.perform(get("/api/me/assessments/{assessmentId}/ranking", ID))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.rank.state").value("RANKED"))
            .andExpect(jsonPath("$.data.rank.value").value(3))
            .andExpect(jsonPath("$.data.rank.basisConditions[0].itemCode").value("INCOME"))
            .andExpect(jsonPath("$.data.rank.pendingHigherRanks[0].rank").value(2))
            .andExpect(jsonPath("$.data.rank.pendingHigherRanks[0].missingFields[0].relation").value("PARENT"))
            .andExpect(jsonPath("$.data.rank.evidenceCount").value(3))
            .andExpect(jsonPath("$.data.points").isEmpty());
    }

    @Test
    void unknownRankingIsNotFoundWithCode() throws Exception {
        when(assessmentRankingService.getRanking(MEMBER_ID, ID)).thenThrow(new AssessmentRecordNotFoundException(ID));

        mockMvc.perform(get("/api/me/assessments/{assessmentId}/ranking", ID))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("ASSESSMENT_RECORD_NOT_FOUND"));
    }

    @Test
    void unknownAssessmentIsNotFoundWithCode() throws Exception {
        when(assessmentConditionService.getConditions(MEMBER_ID, ID))
            .thenThrow(new AssessmentRecordNotFoundException(ID));

        mockMvc.perform(get(URL, ID))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("ASSESSMENT_RECORD_NOT_FOUND"));
    }

    @Test
    void evidencesPassSubjectAndMapSubjectErrors() throws Exception {
        when(assessmentEvidenceService.getEvidences(MEMBER_ID, ID, "CONDITION", "R-1"))
            .thenReturn(new EvidencesResponse(null, true, List.of()));
        when(assessmentEvidenceService.getEvidences(MEMBER_ID, ID, "", null))
            .thenThrow(new InvalidEvidenceSubjectException(""));
        when(assessmentEvidenceService.getEvidences(MEMBER_ID, ID, "CONDITION", "R-none"))
            .thenThrow(new EvidenceSubjectNotFoundException("CONDITION", "R-none"));

        mockMvc.perform(get("/api/me/assessments/{assessmentId}/evidences", ID)
                .param("subjectType", "CONDITION").param("subjectId", "R-1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.isPreviousNotice").value(true))
            .andExpect(jsonPath("$.data.items").isArray());
        mockMvc.perform(get("/api/me/assessments/{assessmentId}/evidences", ID))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("INVALID_SUBJECT"));
        mockMvc.perform(get("/api/me/assessments/{assessmentId}/evidences", ID)
                .param("subjectType", "CONDITION").param("subjectId", "R-none"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("SUBJECT_NOT_FOUND"));
    }

    @Test
    void malformedAssessmentIdIsBadRequest() throws Exception {
        mockMvc.perform(get(URL, "AT-1"))
            .andExpect(status().isBadRequest());
    }
}
