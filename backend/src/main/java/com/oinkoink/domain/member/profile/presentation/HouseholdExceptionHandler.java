package com.oinkoink.domain.member.profile.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.member.profile.application.exception.HouseholdMemberNotDeletableException;
import com.oinkoink.domain.member.profile.application.exception.HouseholdMemberNotFoundException;
import com.oinkoink.domain.member.profile.domain.InvalidHouseholdMemberException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.error.ErrorCode;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/** 세대원 카드·자녀 추가(A24~A27)의 업무 예외를 HTTP 오류로 변환한다. */
@RestControllerAdvice(assignableTypes = HouseholdController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class HouseholdExceptionHandler {

    @ExceptionHandler(HouseholdMemberNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNotFound(HouseholdMemberNotFoundException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("MEMBER_NOT_FOUND", "세대원을 찾지 못했습니다."), HttpStatus.NOT_FOUND, request,
            exception);
    }

    @ExceptionHandler(HouseholdMemberNotDeletableException.class)
    public ResponseEntity<ApiResponse<Void>> handleNotDeletable(HouseholdMemberNotDeletableException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("MEMBER_NOT_DELETABLE", "온보딩에서 입력한 세대원은 지울 수 없습니다."),
            HttpStatus.CONFLICT, request, exception);
    }

    /** 오류 설명에는 보낸 값을 담지 않는다 */
    @ExceptionHandler(InvalidHouseholdMemberException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalid(InvalidHouseholdMemberException exception,
        HttpServletRequest request) {
        return respond(ApiError.of(ErrorCode.VALIDATION_FAILED.name(), ErrorCode.VALIDATION_FAILED.getMessage()),
            HttpStatus.BAD_REQUEST, request, exception);
    }

    private static ResponseEntity<ApiResponse<Void>> respond(ApiError error, HttpStatus status,
        HttpServletRequest request, Exception exception) {
        ApiErrorLogger.logError(error, status.value(), request, exception);
        return ResponseEntity.status(status).body(ApiResponse.failure(error));
    }
}
