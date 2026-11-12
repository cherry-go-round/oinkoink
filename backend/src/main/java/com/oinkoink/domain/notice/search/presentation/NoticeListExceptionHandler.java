package com.oinkoink.domain.notice.search.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.notice.bookmark.presentation.NoticeBookmarkController;
import com.oinkoink.domain.notice.detail.application.exception.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.schedule.presentation.HomeScheduleController;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

@RestControllerAdvice(assignableTypes = {NoticeListController.class, HomeScheduleController.class,
    NoticeBookmarkController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class NoticeListExceptionHandler {

    @ExceptionHandler(InvalidNoticeFilterException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidFilter(InvalidNoticeFilterException exception,
        HttpServletRequest request) {
        ApiError error = ApiError.of("INVALID_NOTICE_FILTER", "공고 검색 조건을 확인해 주세요.");
        ApiErrorLogger.logError(error, HttpStatus.BAD_REQUEST.value(), request, exception);
        return ResponseEntity.badRequest().body(ApiResponse.failure(error));
    }
}
