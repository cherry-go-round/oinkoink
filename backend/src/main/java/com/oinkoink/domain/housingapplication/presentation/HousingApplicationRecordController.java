package com.oinkoink.domain.housingapplication.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.application.ApplicationCreatedResponse;
import com.oinkoink.domain.housingapplication.application.HousingApplicationRecordService;
import com.oinkoink.domain.housingapplication.application.LinkedApplicationRequest;
import com.oinkoink.domain.housingapplication.application.ManualApplicationRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 신청 기록 등록(B10·B11 -310)의 실행. HTTP 계약과 문서는 {@link HousingApplicationRecordApi}에서 관리한다.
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
}
