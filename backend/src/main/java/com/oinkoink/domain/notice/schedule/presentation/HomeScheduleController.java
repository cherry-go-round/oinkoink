package com.oinkoink.domain.notice.schedule.presentation;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notice.detail.application.exception.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.schedule.application.NoticeScheduleService;
import com.oinkoink.domain.notice.schedule.application.dto.response.NoticeScheduleResponse;
import com.oinkoink.domain.notice.schedule.presentation.api.HomeScheduleApi;
import com.oinkoink.global.response.ApiResponse;

@RestController
public class HomeScheduleController implements HomeScheduleApi {
    private final NoticeScheduleService service;

    public HomeScheduleController(NoticeScheduleService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<NoticeScheduleResponse> findSchedules(Long memberId, LocalDate from, LocalDate to,
        @Nullable List<String> region, boolean includeOverlapping) {
        if (region != null && region.isEmpty()) {
            throw new InvalidNoticeFilterException();
        }
        return ApiResponse.success(service.findSchedules(memberId, from, to, region == null ? List.of() : region,
            includeOverlapping));
    }
}
