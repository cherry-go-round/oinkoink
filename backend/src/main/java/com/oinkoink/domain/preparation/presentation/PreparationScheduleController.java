package com.oinkoink.domain.preparation.presentation;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;

import org.jspecify.annotations.Nullable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.preparation.application.PreparationScheduleResponse;
import com.oinkoink.domain.preparation.application.PreparationScheduleService;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;

@RestController
public class PreparationScheduleController {
    private final PreparationScheduleService service;

    public PreparationScheduleController(PreparationScheduleService service) {
        this.service = service;
    }

    @GetMapping("/api/me/preparation/schedules")
    @Operation(summary = "내 신청 일정 달력", description = "month(YYYY-MM) 또는 date(YYYY-MM-DD) 중 하나를 지정한다.")
    public ApiResponse<PreparationScheduleResponse> findSchedules(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @RequestParam(required = false) @Nullable String month,
        @RequestParam(required = false) @Nullable String date) {
        if ((month == null) == (date == null)) {
            throw new IllegalArgumentException("month 또는 date 중 하나를 지정해 주세요.");
        }
        LocalDate from;
        LocalDate to;
        try {
            if (month != null && month.matches("[0-9]{4}-[0-9]{2}")) {
                YearMonth selected = YearMonth.parse(month);
                from = selected.atDay(1);
                to = selected.atEndOfMonth();
            } else if (date != null && date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) {
                from = LocalDate.parse(date);
                to = from;
            } else {
                throw new IllegalArgumentException("날짜 형식을 확인해 주세요.");
            }
        } catch (DateTimeParseException exception) {
            throw new IllegalArgumentException("날짜 형식을 확인해 주세요.", exception);
        }
        return ApiResponse.success(service.findSchedules(memberId, from, to));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidInput(IllegalArgumentException exception) {
        return ResponseEntity.badRequest().body(ApiResponse.failure(
            ApiError.of("VALIDATION_FAILED", "달력 조회 날짜를 확인해 주세요.")));
    }
}
