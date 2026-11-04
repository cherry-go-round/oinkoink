package com.oinkoink.domain.housingapplication.presentation;

import org.jspecify.annotations.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.application.ApplicationScope;
import com.oinkoink.domain.housingapplication.application.MyApplicationDetailResponse;
import com.oinkoink.domain.housingapplication.application.MyApplicationListResponse;
import com.oinkoink.domain.housingapplication.application.MyApplicationService;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name = "신청 기록")
public class MyApplicationController {
    private final MyApplicationService service;

    public MyApplicationController(MyApplicationService service) {
        this.service = service;
    }

    @GetMapping("/api/me/housing-applications")
    @Operation(summary = "내 신청 목록(B2)")
    public ApiResponse<MyApplicationListResponse> findApplications(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "ACTIVE 진행 중 · CLOSED 종료. 없으면 전체")
        @RequestParam(required = false) @Nullable ApplicationScope scope,
        @Parameter(description = "그 공고의 기록만. 공고 상세의 기록 버튼에 쓴다")
        @RequestParam(required = false) @Nullable String noticeId) {
        return ApiResponse.success(service.findApplications(memberId, scope, noticeId));
    }

    @GetMapping("/api/me/housing-applications/{applicationId}")
    @Operation(summary = "신청 상세(B3)")
    public ApiResponse<MyApplicationDetailResponse> getApplication(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @PathVariable String applicationId) {
        return ApiResponse.success(service.getApplication(memberId, applicationId));
    }
}
