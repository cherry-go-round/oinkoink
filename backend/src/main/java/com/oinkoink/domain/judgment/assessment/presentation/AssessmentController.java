package com.oinkoink.domain.judgment.assessment.presentation;

import java.util.Objects;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.judgment.assessment.application.AssessmentConditionService;
import com.oinkoink.domain.judgment.assessment.application.AssessmentEvidenceService;
import com.oinkoink.domain.judgment.assessment.application.AssessmentRankingService;
import com.oinkoink.domain.judgment.assessment.application.dto.response.ConditionsResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse;
import com.oinkoink.domain.judgment.assessment.presentation.api.AssessmentApi;
import com.oinkoink.domain.judgment.directcheck.application.DirectCheckService;
import com.oinkoink.domain.judgment.directcheck.application.dto.response.DirectCheckResponse;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.global.response.ApiResponse;

/**
 * 판정 기록의 신청 구분별 조회(A3·A4·A7)와 직접 확인 체크(A31·A32)의 실행. HTTP 계약과 문서는 {@link AssessmentApi}에서 관리한다.
 */
@RestController
public class AssessmentController implements AssessmentApi {

    private final AssessmentConditionService assessmentConditionService;
    private final AssessmentRankingService assessmentRankingService;
    private final AssessmentEvidenceService assessmentEvidenceService;
    private final DirectCheckService directCheckService;

    public AssessmentController(AssessmentConditionService assessmentConditionService,
        AssessmentRankingService assessmentRankingService, AssessmentEvidenceService assessmentEvidenceService,
        DirectCheckService directCheckService) {
        this.assessmentConditionService = assessmentConditionService;
        this.assessmentRankingService = assessmentRankingService;
        this.assessmentEvidenceService = assessmentEvidenceService;
        this.directCheckService = directCheckService;
    }

    @Override
    public ApiResponse<ConditionsResponse> getConditions(Long memberId, String assessmentId) {
        return ApiResponse.success(assessmentConditionService.getConditions(memberId, assessmentId));
    }

    @Override
    public ApiResponse<RankingResponse> getRanking(Long memberId, String assessmentId) {
        return ApiResponse.success(assessmentRankingService.getRanking(memberId, assessmentId));
    }

    /**
     * 대상 종류가 없으면 빈 값으로 넘겨 {@code INVALID_SUBJECT}로 답한다(공통 필수 파라미터 오류 대신).
     */
    @Override
    public ApiResponse<EvidencesResponse> getEvidences(Long memberId, String assessmentId,
        @Nullable String subjectType, @Nullable String subjectId) {
        return ApiResponse.success(assessmentEvidenceService.getEvidences(memberId, assessmentId,
            Objects.requireNonNullElse(subjectType, ""), subjectId));
    }

    @Override
    public ApiResponse<DirectCheckResponse> checkDirectCondition(Long memberId, String assessmentId,
        String conditionId) {
        return ApiResponse.success(directCheckService.checkCondition(memberId, assessmentId, conditionId));
    }

    @Override
    public ApiResponse<DirectCheckResponse> uncheckDirectCondition(Long memberId, String assessmentId,
        String conditionId) {
        return ApiResponse.success(directCheckService.uncheckCondition(memberId, assessmentId, conditionId));
    }
}
