package com.oinkoink.domain.judgment.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.judgment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.application.dto.response.AssessmentResponse;
import com.oinkoink.global.response.ApiResponse;

/**
 * 공고 판정 조회·실행(A1·A2)의 실행. HTTP 계약과 문서는 {@link NoticeAssessmentApi}에서 관리한다.
 */
@RestController
public class NoticeAssessmentController implements NoticeAssessmentApi {

    private final NoticeAssessmentService noticeAssessmentService;

    public NoticeAssessmentController(NoticeAssessmentService noticeAssessmentService) {
        this.noticeAssessmentService = noticeAssessmentService;
    }

    @Override
    public ApiResponse<AssessmentResponse> getAssessment(Long memberId, String noticeId) {
        return ApiResponse.success(noticeAssessmentService.getAssessment(memberId, noticeId));
    }

    @Override
    public ApiResponse<AssessmentResponse> createAssessment(Long memberId, String noticeId) {
        return ApiResponse.success(noticeAssessmentService.createAssessment(memberId, noticeId));
    }
}
