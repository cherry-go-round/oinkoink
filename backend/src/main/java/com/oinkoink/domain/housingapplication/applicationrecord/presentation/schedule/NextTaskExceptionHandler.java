package com.oinkoink.domain.housingapplication.applicationrecord.presentation.schedule;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.response.ApiResponse;

/** 다음 할 일(B17)의 업무 예외를 HTTP 오류로 바꾼다. B3과 같은 코드를 쓴다. */
@RestControllerAdvice(assignableTypes = NextTaskController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class NextTaskExceptionHandler {

    @ExceptionHandler(ApplicationNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleApplicationNotFound(ApplicationNotFoundException exception) {
        return ResponseEntity.status(404).body(ApiResponse.failure(
            ApiError.of("APPLICATION_NOT_FOUND", "신청 기록이 없습니다.")));
    }
}
