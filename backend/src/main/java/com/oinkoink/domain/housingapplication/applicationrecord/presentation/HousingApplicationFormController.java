package com.oinkoink.domain.housingapplication.applicationrecord.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.HousingApplicationFormService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.api.HousingApplicationFormApi;
import com.oinkoink.global.response.ApiResponse;

/**
 * 신청 기록 입력 정보(B9 -241)의 실행. HTTP 계약과 문서는 {@link HousingApplicationFormApi}에서 관리한다.
 */
@RestController
public class HousingApplicationFormController implements HousingApplicationFormApi {

    private final HousingApplicationFormService service;

    public HousingApplicationFormController(HousingApplicationFormService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<HousingApplicationFormResponse> getHousingApplicationForm(Long memberId, String noticeId) {
        return ApiResponse.success(service.getHousingApplicationForm(memberId, noticeId));
    }
}
