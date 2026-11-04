package com.oinkoink.domain.housingapplication.presentation;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.application.HomeApplicationsResponse;
import com.oinkoink.domain.housingapplication.application.HomeApplicationsService;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;

@RestController
public class HomeApplicationsController {
    private final HomeApplicationsService service;

    public HomeApplicationsController(HomeApplicationsService service) {
        this.service = service;
    }

    @GetMapping("/api/me/home/applications")
    @Operation(summary = "홈 신청 기록 카드(A22)")
    public ApiResponse<HomeApplicationsResponse> findApplications(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId) {
        return ApiResponse.success(service.findApplications(memberId));
    }
}
