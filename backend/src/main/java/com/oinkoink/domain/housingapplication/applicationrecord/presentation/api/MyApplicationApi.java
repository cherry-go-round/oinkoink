package com.oinkoink.domain.housingapplication.applicationrecord.presentation.api;

import org.jspecify.annotations.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationScope;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationDetailResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;

/** 내 신청 목록(B2)·신청 상세(B3)의 HTTP 계약과 문서. 실행은 {@code MyApplicationController}가 담당한다. */
@Tag(name = "신청 기록")
public interface MyApplicationApi {

    @GetMapping("/api/me/housing-applications")
    @Operation(summary = "내 신청 목록(B2)")
    ApiResponse<MyApplicationListResponse> findApplications(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "ACTIVE 진행 중 · CLOSED 종료. 없으면 전체")
        @RequestParam(name = "scope", required = false) @Nullable ApplicationScope scope,
        @Parameter(description = "그 공고의 기록만. 공고 상세의 기록 버튼에 쓴다")
        @RequestParam(name = "noticeId", required = false) @Nullable String noticeId);

    @GetMapping("/api/me/housing-applications/{applicationId}")
    @Operation(summary = "신청 상세(B3)")
    ApiResponse<MyApplicationDetailResponse> getApplication(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @PathVariable("applicationId") String applicationId);
}
