package com.oinkoink.domain.housingapplication.applicationrecord.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ActiveApplicationsResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;

/** 홈 진행 중 신청 기록(A22)의 HTTP 계약과 문서. 실행은 {@code HomeApplicationsController}가 담당한다. */
@Tag(name = "홈")
public interface HomeApplicationsApi {

    @GetMapping("/api/me/home/applications")
    @Operation(summary = "홈 신청 기록 카드(A22)")
    ApiResponse<ActiveApplicationsResponse> findApplications(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId);
}
