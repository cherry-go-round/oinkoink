package com.oinkoink.domain.housingapplication.applicationrecord.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ActiveApplicationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ActiveApplicationsResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.api.HomeApplicationsApi;
import com.oinkoink.global.response.ApiResponse;

@RestController
public class HomeApplicationsController implements HomeApplicationsApi {
    private final ActiveApplicationService service;

    public HomeApplicationsController(ActiveApplicationService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<ActiveApplicationsResponse> findApplications(Long memberId) {
        return ApiResponse.success(service.findApplications(memberId));
    }
}
