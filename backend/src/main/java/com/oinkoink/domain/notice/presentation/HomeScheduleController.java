package com.oinkoink.domain.notice.presentation;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notice.application.HomeScheduleResponse;
import com.oinkoink.domain.notice.application.HomeScheduleService;
import com.oinkoink.domain.notice.application.InvalidNoticeFilterException;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;

@RestController
public class HomeScheduleController {
    private final HomeScheduleService service;

    public HomeScheduleController(HomeScheduleService service) {
        this.service = service;
    }

    @GetMapping("/api/me/home/schedules")
    @Operation(summary = "홈 공고 일정(A21)",
        description = "양 끝 포함 최대 31일. region은 5자리 코드 반복, 생략하면 전국. 내 신청은 지역 무관.")
    public ApiResponse<HomeScheduleResponse> findSchedules(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(required = false) @Nullable List<String> region) {
        if (region != null && region.isEmpty()) {
            throw new InvalidNoticeFilterException();
        }
        return ApiResponse.success(service.findSchedules(memberId, from, to, region == null ? List.of() : region));
    }
}
