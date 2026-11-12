package com.oinkoink.domain.housingapplication.applicationrecord.presentation.multipleapplication;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.MultipleApplicationGuidanceService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.multipleapplication.api.MultipleApplicationGuidanceApi;
import com.oinkoink.global.response.ApiResponse;

/** 신청 기록 카드 중복신청 안내(B15 -376)의 실행. HTTP 계약과 문서는 {@link MultipleApplicationGuidanceApi}에서 관리한다. */
@RestController
public class MultipleApplicationGuidanceController implements MultipleApplicationGuidanceApi {

    private final MultipleApplicationGuidanceService service;

    public MultipleApplicationGuidanceController(MultipleApplicationGuidanceService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<MultipleApplicationGuidanceResponse> findActiveNotices(Long memberId) {
        return ApiResponse.success(service.findActiveNotices(memberId));
    }
}
