package com.oinkoink.domain.housingapplication.applicationrecord.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/** 내 신청(B2·B3)의 업무 예외를 HTTP 오류로 변환한다. */
@RestControllerAdvice(assignableTypes = MyApplicationController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class MyApplicationExceptionHandler {

    @ExceptionHandler(ApplicationNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleApplicationNotFound(ApplicationNotFoundException exception,
        HttpServletRequest request) {
        ApiError error = ApiError.of("APPLICATION_NOT_FOUND", "신청 기록이 없습니다.");
        ApiErrorLogger.logError(error, HttpStatus.NOT_FOUND.value(), request, exception);
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ApiResponse.failure(error));
    }
}
