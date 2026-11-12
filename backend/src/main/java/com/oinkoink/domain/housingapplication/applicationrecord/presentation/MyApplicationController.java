package com.oinkoink.domain.housingapplication.applicationrecord.presentation;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationScope;
import com.oinkoink.domain.housingapplication.applicationrecord.application.MyApplicationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationDetailResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.api.MyApplicationApi;
import com.oinkoink.global.response.ApiResponse;

@RestController
public class MyApplicationController implements MyApplicationApi {
    private final MyApplicationService service;

    public MyApplicationController(MyApplicationService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<MyApplicationListResponse> findApplications(Long memberId, @Nullable ApplicationScope scope,
        @Nullable String noticeId) {
        return ApiResponse.success(service.findApplications(memberId, scope, noticeId));
    }

    @Override
    public ApiResponse<MyApplicationDetailResponse> getApplication(Long memberId, String applicationId) {
        return ApiResponse.success(service.getApplication(memberId, applicationId));
    }
}
