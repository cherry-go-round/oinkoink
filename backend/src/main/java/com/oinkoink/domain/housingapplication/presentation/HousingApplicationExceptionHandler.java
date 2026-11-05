package com.oinkoink.domain.housingapplication.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.notice.application.NoticeDetailNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 신청 기록 API의 업무 예외를 HTTP 오류로 변환한다. 없는 공고는 판정·공고 상세 API와 같은 {@code NOTICE_NOT_FOUND}다.
 */
@RestControllerAdvice(assignableTypes = {HousingApplicationFormController.class,
    NoticeMultipleApplicationController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class HousingApplicationExceptionHandler {

    @ExceptionHandler(NoticeDetailNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNoticeNotFound(NoticeDetailNotFoundException exception,
        HttpServletRequest request) {
        ApiError error = ApiError.of("NOTICE_NOT_FOUND", "공고가 없습니다.");
        ApiErrorLogger.logError(error, HttpStatus.NOT_FOUND.value(), request, exception);
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ApiResponse.failure(error));
    }
}
