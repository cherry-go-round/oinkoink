package com.oinkoink.domain.member.profile.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.member.profile.application.exception.OnboardingIncompleteException;
import com.oinkoink.domain.member.profile.domain.InvalidProfileAnswerException;
import com.oinkoink.domain.member.profile.domain.onboarding.OnboardingStepNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/** 온보딩·내 프로필(U1~U3)의 업무 예외를 HTTP 오류로 변환한다. */
@RestControllerAdvice(assignableTypes = ProfileController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ProfileExceptionHandler {

    @ExceptionHandler(OnboardingStepNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleStepNotFound(OnboardingStepNotFoundException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("ONBOARDING_STEP_NOT_FOUND", "없는 온보딩 단계입니다."), HttpStatus.NOT_FOUND,
            request, exception);
    }

    /** 오류 설명에는 어떤 질문이 문제인지만 담고 보낸 값은 담지 않는다 */
    @ExceptionHandler(InvalidProfileAnswerException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidAnswer(InvalidProfileAnswerException exception,
        HttpServletRequest request) {
        String message = InvalidProfileAnswerException.NOT_SKIPPABLE.equals(exception.getCode())
            ? "이 질문은 넘어갈 수 없습니다."
            : "답을 확인해 주세요.";
        return respond(ApiError.of(exception.getCode(), message), HttpStatus.BAD_REQUEST, request, exception);
    }

    @ExceptionHandler(OnboardingIncompleteException.class)
    public ResponseEntity<ApiResponse<Void>> handleIncomplete(OnboardingIncompleteException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("ONBOARDING_INCOMPLETE",
            exception.getResumeStep() + "단계에 아직 답하지 않은 질문이 있습니다."), HttpStatus.CONFLICT, request, exception);
    }

    private static ResponseEntity<ApiResponse<Void>> respond(ApiError error, HttpStatus status,
        HttpServletRequest request, Exception exception) {
        ApiErrorLogger.logError(error, status.value(), request, exception);
        return ResponseEntity.status(status).body(ApiResponse.failure(error));
    }
}
