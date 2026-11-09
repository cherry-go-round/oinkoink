package com.oinkoink.domain.housingapplication.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.application.ActiveApplicationService;
import com.oinkoink.domain.housingapplication.application.dto.response.ActiveApplicationsResponse;
import com.oinkoink.domain.housingapplication.presentation.api.HomeApplicationsApi;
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
