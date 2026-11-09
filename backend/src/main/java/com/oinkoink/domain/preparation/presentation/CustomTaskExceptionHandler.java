package com.oinkoink.domain.preparation.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.preparation.application.exception.CustomTaskNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.response.ApiResponse;

@RestControllerAdvice(assignableTypes = CustomTaskController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CustomTaskExceptionHandler {
    @ExceptionHandler(CustomTaskNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleTaskNotFound(CustomTaskNotFoundException exception) {
        return ResponseEntity.status(404).body(ApiResponse.failure(
            ApiError.of("CUSTOM_TASK_NOT_FOUND", "할 일이 없습니다.")));
    }

    @ExceptionHandler(ApplicationNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleApplicationNotFound(ApplicationNotFoundException exception) {
        return ResponseEntity.status(404).body(ApiResponse.failure(
            ApiError.of("APPLICATION_NOT_FOUND", "신청 기록이 없습니다.")));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidInput(IllegalArgumentException exception) {
        return ResponseEntity.badRequest().body(ApiResponse.failure(
            ApiError.of("VALIDATION_FAILED", "할 일 입력값을 확인해 주세요.")));
    }
}
