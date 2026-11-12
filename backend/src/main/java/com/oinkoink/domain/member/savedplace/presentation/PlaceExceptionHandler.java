package com.oinkoink.domain.member.savedplace.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.member.savedplace.application.exception.CommuteRateLimitedException;
import com.oinkoink.domain.member.savedplace.application.exception.PlaceSearchUnavailableException;
import com.oinkoink.domain.member.savedplace.domain.SavedPlaceLabelDuplicatedException;
import com.oinkoink.domain.member.savedplace.domain.SavedPlaceLimitExceededException;
import com.oinkoink.domain.member.savedplace.domain.SavedPlaceNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/** 내 장소(U6~U10)와 출퇴근 경로(A29)의 업무 예외를 HTTP 오류로 변환한다. */
@RestControllerAdvice(assignableTypes = {PlaceController.class, CommuteController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class PlaceExceptionHandler {

    @ExceptionHandler(SavedPlaceNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNotFound(SavedPlaceNotFoundException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("PLACE_NOT_FOUND", "장소를 찾지 못했습니다."), HttpStatus.NOT_FOUND, request,
            exception);
    }

    @ExceptionHandler(SavedPlaceLabelDuplicatedException.class)
    public ResponseEntity<ApiResponse<Void>> handleLabelDuplicated(SavedPlaceLabelDuplicatedException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("PLACE_LABEL_DUPLICATED", "같은 이름의 장소가 이미 있습니다."), HttpStatus.CONFLICT,
            request, exception);
    }

    @ExceptionHandler(SavedPlaceLimitExceededException.class)
    public ResponseEntity<ApiResponse<Void>> handleLimitExceeded(SavedPlaceLimitExceededException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("PLACE_LIMIT_EXCEEDED", "장소는 5개까지 저장할 수 있습니다."), HttpStatus.CONFLICT,
            request, exception);
    }

    @ExceptionHandler(CommuteRateLimitedException.class)
    public ResponseEntity<ApiResponse<Void>> handleRateLimited(CommuteRateLimitedException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("COMMUTE_RATE_LIMITED", "잠시 뒤 다시 시도해 주세요."), HttpStatus.TOO_MANY_REQUESTS,
            request, exception);
    }

    @ExceptionHandler(PlaceSearchUnavailableException.class)
    public ResponseEntity<ApiResponse<Void>> handleSearchUnavailable(PlaceSearchUnavailableException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("PLACE_SEARCH_UNAVAILABLE", "지금은 장소를 검색할 수 없습니다."),
            HttpStatus.SERVICE_UNAVAILABLE, request, exception);
    }

    private static ResponseEntity<ApiResponse<Void>> respond(ApiError error, HttpStatus status,
        HttpServletRequest request, Exception exception) {
        ApiErrorLogger.logError(error, status.value(), request, exception);
        return ResponseEntity.status(status).body(ApiResponse.failure(error));
    }
}
