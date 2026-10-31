package com.oinkoink.domain.judgment.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.judgment.application.NoticeVersionNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 판정 업무의 예외를 HTTP 오류로 변환한다. 업무 예외를 global에 의존시키지 않는다.
 */
@RestControllerAdvice(assignableTypes = NoticeJudgmentController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class JudgmentExceptionHandler {

    @ExceptionHandler(NoticeVersionNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNoticeVersionNotFound(NoticeVersionNotFoundException exception,
        HttpServletRequest request) {
        ApiError error = ApiError.of("NOTICE_VERSION_NOT_FOUND", "공고 버전이 없습니다.");
        ApiErrorLogger.logError(error, HttpStatus.NOT_FOUND.value(), request, exception);
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ApiResponse.failure(error));
    }
}
