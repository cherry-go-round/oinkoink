package com.oinkoink.domain.housingapplication.applicationrecord.presentation.schedule;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;

import org.jspecify.annotations.Nullable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.PreparationScheduleService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.PreparationScheduleResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.schedule.api.PreparationScheduleApi;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.response.ApiResponse;

/**
 * 내 신청 일정 달력의 실행. HTTP 계약과 문서는 {@link PreparationScheduleApi}에서 관리한다.
 */
@RestController
public class PreparationScheduleController implements PreparationScheduleApi {
    private final PreparationScheduleService service;

    public PreparationScheduleController(PreparationScheduleService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<PreparationScheduleResponse> findSchedules(Long memberId, @Nullable String month,
        @Nullable String date) {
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
