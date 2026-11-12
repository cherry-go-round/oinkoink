package com.oinkoink.domain.housingapplication.applicationrecord.presentation.status;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.status.HousingApplicationStatusService;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.SubmissionStage;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.status.api.HousingApplicationStatusApi;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.status.dto.StatusChangeRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 신청 상태 변경(B4)·제출 기록(B5)·제출 취소(B6)의 실행. HTTP 계약과 문서는 {@link HousingApplicationStatusApi}에서 관리한다.
 */
@RestController
public class HousingApplicationStatusController implements HousingApplicationStatusApi {

    private final HousingApplicationStatusService service;

    public HousingApplicationStatusController(HousingApplicationStatusService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<Void> changeStatus(Long memberId, String applicationId, StatusChangeRequest request) {
        service.changeStatus(memberId, applicationId, request.toServiceRequest());
        return ApiResponse.success(null);
    }

    @Override
    public ApiResponse<Void> recordSubmission(Long memberId, String applicationId, SubmissionStage stage) {
        service.recordSubmission(memberId, applicationId, stage);
        return ApiResponse.success(null);
    }

    @Override
    public ApiResponse<Void> cancelSubmission(Long memberId, String applicationId, SubmissionStage stage) {
        service.cancelSubmission(memberId, applicationId, stage);
        return ApiResponse.success(null);
    }
}
