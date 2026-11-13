package com.oinkoink.domain.housingapplication.applicationrecord.presentation.schedule.api;

import org.jspecify.annotations.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.PreparationScheduleResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 내 신청 일정 달력의 HTTP 계약·문서. 회원은 JWT의 회원 id다. Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "일정")
public interface PreparationScheduleApi {

    @GetMapping("/api/me/preparation/schedules")
    @Operation(
        summary = "내 신청 일정 달력",
        description = "month(YYYY-MM) 또는 date(YYYY-MM-DD) 중 하나를 지정한다.")
    ApiResponse<PreparationScheduleResponse> findSchedules(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @RequestParam(name = "month")
        @Nullable String month,
        @RequestParam(name = "date")
        @Nullable String date);
}
