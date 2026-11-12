package com.oinkoink.domain.notice.detail.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.notice.bookmark.presentation.NoticeBookmarkController;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.detail.application.exception.RentConditionNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 공고 상세(A14~A17)의 업무 예외를 HTTP 오류로 변환한다. 없는 공고는 판정 API와 같은 {@code NOTICE_NOT_FOUND}다.
 */
@RestControllerAdvice(assignableTypes = {NoticeDetailController.class, NoticeBookmarkController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class NoticeDetailExceptionHandler {

    @ExceptionHandler(NoticeDetailNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNoticeNotFound(NoticeDetailNotFoundException exception,
        HttpServletRequest request) {
        ApiError error = ApiError.of("NOTICE_NOT_FOUND", "공고가 없습니다.");
        ApiErrorLogger.logError(error, HttpStatus.NOT_FOUND.value(), request, exception);
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ApiResponse.failure(error));
    }

    @ExceptionHandler(RentConditionNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleRentConditionNotFound(RentConditionNotFoundException exception,
        HttpServletRequest request) {
        ApiError error = ApiError.of("RENT_CONDITION_NOT_FOUND", "임대조건이 없습니다.");
        ApiErrorLogger.logError(error, HttpStatus.NOT_FOUND.value(), request, exception);
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ApiResponse.failure(error));
    }
}
