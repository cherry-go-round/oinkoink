package com.oinkoink.domain.housingapplication.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.housingapplication.application.exception.HouseNotFoundException;
import com.oinkoink.domain.notice.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/** 공고별 찜 API(F1~F3)의 업무 예외를 HTTP 오류로 바꾼다. 공고 없음은 공고 상세(A14~A17)와 같은 코드다. */
@RestControllerAdvice(assignableTypes = HouseLikeController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class HouseLikeExceptionHandler {

    @ExceptionHandler(NoticeDetailNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNoticeNotFound(NoticeDetailNotFoundException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("NOTICE_NOT_FOUND", "공고가 없습니다."), HttpStatus.NOT_FOUND, request, exception);
    }

    /** 지금 공고에 없는 주택. 오류 설명에는 보낸 값을 담지 않는다 */
    @ExceptionHandler(HouseNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleHouseNotFound(HouseNotFoundException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("HOUSE_NOT_FOUND", "공고에 그 주택이 없습니다."), HttpStatus.NOT_FOUND, request,
            exception);
    }

    private static ResponseEntity<ApiResponse<Void>> respond(ApiError error, HttpStatus status,
        HttpServletRequest request, Exception exception) {
        ApiErrorLogger.logError(error, status.value(), request, exception);
        return ResponseEntity.status(status).body(ApiResponse.failure(error));
    }
}
