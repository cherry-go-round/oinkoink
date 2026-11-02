package com.oinkoink.domain.judgment.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.judgment.application.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.application.AssessmentRecordNotFoundException;
import com.oinkoink.domain.judgment.application.NoticeNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 판정 업무의 예외를 HTTP 오류로 변환한다. 업무 예외를 global에 의존시키지 않는다.
 */
@RestControllerAdvice(assignableTypes = {NoticeAssessmentController.class, AssessmentController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class JudgmentExceptionHandler {

    @ExceptionHandler(NoticeNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNoticeNotFound(NoticeNotFoundException exception,
        HttpServletRequest request) {
        return notFound(ApiError.of("NOTICE_NOT_FOUND", "공고가 없습니다."), request, exception);
    }

    /**
     * 정상 흐름이다. 화면은 이 응답을 받으면 A2로 판정한다(명세 1.1).
     */
    @ExceptionHandler(AssessmentNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleAssessmentNotFound(AssessmentNotFoundException exception,
        HttpServletRequest request) {
        return notFound(ApiError.of("ASSESSMENT_NOT_FOUND", "지금 기준 판정 결과가 없습니다. 판정을 실행해 주세요."),
            request, exception);
    }

    /**
     * 남의 기록이 있는지 드러내지 않도록 없음·본인 아님·신청 구분 없음을 같은 응답으로 준다.
     */
    @ExceptionHandler(AssessmentRecordNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleAssessmentRecordNotFound(AssessmentRecordNotFoundException exception,
        HttpServletRequest request) {
        return notFound(ApiError.of("ASSESSMENT_RECORD_NOT_FOUND", "판정 기록이 없습니다."), request, exception);
    }

    private static ResponseEntity<ApiResponse<Void>> notFound(ApiError error, HttpServletRequest request,
        RuntimeException exception) {
        ApiErrorLogger.logError(error, HttpStatus.NOT_FOUND.value(), request, exception);
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ApiResponse.failure(error));
    }
}
