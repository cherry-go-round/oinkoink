package com.oinkoink.domain.judgment.assessment.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.judgment.assessment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentResponse;
import com.oinkoink.domain.judgment.assessment.presentation.api.NoticeAssessmentApi;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackService;
import com.oinkoink.domain.judgment.noticeanswer.application.dto.response.MyTrackResponse;
import com.oinkoink.domain.judgment.noticeanswer.presentation.dto.MyTrackRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 공고 판정 조회·실행(A1·A2)과 내 신청 구분 지정(A6)의 실행. HTTP 계약과 문서는 {@link NoticeAssessmentApi}에서 관리한다.
 */
@RestController
public class NoticeAssessmentController implements NoticeAssessmentApi {

    private final NoticeAssessmentService noticeAssessmentService;
    private final MyTrackService myTrackService;

    public NoticeAssessmentController(NoticeAssessmentService noticeAssessmentService, MyTrackService myTrackService) {
        this.noticeAssessmentService = noticeAssessmentService;
        this.myTrackService = myTrackService;
    }

    @Override
    public ApiResponse<AssessmentResponse> getAssessment(Long memberId, String noticeId) {
        return ApiResponse.success(noticeAssessmentService.getAssessment(memberId, noticeId));
    }

    @Override
    public ApiResponse<AssessmentResponse> createAssessment(Long memberId, String noticeId) {
        return ApiResponse.success(noticeAssessmentService.createAssessment(memberId, noticeId));
    }

    @Override
    public ApiResponse<MyTrackResponse> updateMyTrack(Long memberId, String noticeId, MyTrackRequest request) {
        return ApiResponse.success(myTrackService.updateMyTrack(memberId, noticeId, request.trackId()));
    }
}
