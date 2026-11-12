package com.oinkoink.domain.housingapplication.applicationrecord.presentation.confirmation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.error.ErrorCode;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/** 상태 확인 건 API(B18·B19)의 업무 예외를 HTTP 오류로 바꾼다. 코드는 신청 기록 API와 같다. */
@RestControllerAdvice(assignableTypes = StatusConfirmationController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class StatusConfirmationExceptionHandler {

    /** 확인 건 표에 없는 키. 오류 설명에는 보낸 값을 담지 않는다 */
    @ExceptionHandler(InvalidApplicationRecordException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidKey(InvalidApplicationRecordException exception,
        HttpServletRequest request) {
        return respond(ApiError.of(ErrorCode.VALIDATION_FAILED.name(), ErrorCode.VALIDATION_FAILED.getMessage()),
            HttpStatus.BAD_REQUEST, request, exception);
    }

    /** 다른 회원의 기록인지 드러내지 않도록 없는 기록과 같게 답한다(B3과 같음) */
    @ExceptionHandler(ApplicationNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleApplicationNotFound(ApplicationNotFoundException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("APPLICATION_NOT_FOUND", "신청 기록이 없습니다."), HttpStatus.NOT_FOUND, request,
            exception);
    }

    private static ResponseEntity<ApiResponse<Void>> respond(ApiError error, HttpStatus status,
        HttpServletRequest request, Exception exception) {
        ApiErrorLogger.logError(error, status.value(), request, exception);
        return ResponseEntity.status(status).body(ApiResponse.failure(error));
    }
}
