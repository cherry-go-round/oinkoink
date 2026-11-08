package com.oinkoink.domain.housingapplication.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.application.ApplicationAnswersRequest;
import com.oinkoink.domain.housingapplication.application.ApplicationCreatedResponse;
import com.oinkoink.domain.housingapplication.application.HousingApplicationRecordService;
import com.oinkoink.domain.housingapplication.application.LinkedApplicationRequest;
import com.oinkoink.domain.housingapplication.application.ManualApplicationRequest;
import com.oinkoink.domain.housingapplication.application.ManualNoticeRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 신청 기록 등록(B10·B11 -310)·수정(B12·B13)·삭제(B7 -242)의 실행. HTTP 계약과 문서는 {@link HousingApplicationRecordApi}에서 관리한다.
 */
@RestController
public class HousingApplicationRecordController implements HousingApplicationRecordApi {

    private final HousingApplicationRecordService service;

    public HousingApplicationRecordController(HousingApplicationRecordService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<ApplicationCreatedResponse> createLinkedApplication(Long memberId,
        LinkedApplicationRequest request) {
        return ApiResponse.success(service.createLinked(memberId, request));
    }

    @Override
    public ApiResponse<ApplicationCreatedResponse> createManualApplication(Long memberId,
        ManualApplicationRequest request) {
        return ApiResponse.success(service.createManual(memberId, request));
    }

    @Override
    public ApiResponse<Void> replaceApplicationAnswers(Long memberId, String applicationId,
        ApplicationAnswersRequest request) {
        service.replaceAnswers(memberId, applicationId, request);
        return ApiResponse.success(null);
    }

    @Override
    public ApiResponse<Void> replaceManualNotice(Long memberId, String applicationId, ManualNoticeRequest request) {
        service.replaceManualNotice(memberId, applicationId, request);
        return ApiResponse.success(null);
    }

    @Override
    public ApiResponse<Void> deleteApplication(Long memberId, String applicationId) {
        service.deleteApplication(memberId, applicationId);
        return ApiResponse.success(null);
    }
}
