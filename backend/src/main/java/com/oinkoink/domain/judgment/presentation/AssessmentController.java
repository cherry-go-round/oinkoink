package com.oinkoink.domain.judgment.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.judgment.application.AssessmentConditionService;
import com.oinkoink.domain.judgment.application.dto.response.ConditionsResponse;
import com.oinkoink.global.response.ApiResponse;

/**
 * 판정 기록의 신청 구분별 조회(A3)의 실행. HTTP 계약과 문서는 {@link AssessmentApi}에서 관리한다.
 */
@RestController
public class AssessmentController implements AssessmentApi {

    private final AssessmentConditionService assessmentConditionService;

    public AssessmentController(AssessmentConditionService assessmentConditionService) {
        this.assessmentConditionService = assessmentConditionService;
    }

    @Override
    public ApiResponse<ConditionsResponse> getConditions(Long memberId, String assessmentId) {
        return ApiResponse.success(assessmentConditionService.getConditions(memberId, assessmentId));
    }
}
