package com.oinkoink.domain.notice.document.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.document.application.exception.EvidenceSubjectNotFoundException;
import com.oinkoink.domain.notice.document.application.exception.InvalidEvidenceSubjectException;
import com.oinkoink.domain.notice.document.application.exception.NoticeFileNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 공고 첨부·파일·근거(A8~A10)의 업무 예외를 HTTP 오류로 변환한다(-301, 명세 Reference · 오류 코드).
 */
@RestControllerAdvice(assignableTypes = NoticeEvidenceController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class NoticeEvidenceExceptionHandler {

    @ExceptionHandler(NoticeDetailNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNoticeNotFound(NoticeDetailNotFoundException exception,
        HttpServletRequest request) {
        return respond(HttpStatus.NOT_FOUND, ApiError.of("NOTICE_NOT_FOUND", "공고가 없습니다."), request, exception);
    }

    /**
     * 명세 오류 코드에 파일 없음이 없어 {@code FILE_NOT_FOUND}를 쓴다(명세 A9 「BE 구현」).
     */
    @ExceptionHandler(NoticeFileNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleFileNotFound(NoticeFileNotFoundException exception,
        HttpServletRequest request) {
        return respond(HttpStatus.NOT_FOUND, ApiError.of("FILE_NOT_FOUND", "파일이 없습니다."), request, exception);
    }

    @ExceptionHandler(InvalidEvidenceSubjectException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidSubject(InvalidEvidenceSubjectException exception,
        HttpServletRequest request) {
        return respond(HttpStatus.BAD_REQUEST, ApiError.of("INVALID_SUBJECT", "근거 대상을 확인해 주세요."), request,
            exception);
    }

    @ExceptionHandler(EvidenceSubjectNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleSubjectNotFound(EvidenceSubjectNotFoundException exception,
        HttpServletRequest request) {
        return respond(HttpStatus.NOT_FOUND, ApiError.of("SUBJECT_NOT_FOUND", "근거 대상이 없습니다."), request,
            exception);
    }

    private static ResponseEntity<ApiResponse<Void>> respond(HttpStatus status, ApiError error,
        HttpServletRequest request, RuntimeException exception) {
        ApiErrorLogger.logError(error, status.value(), request, exception);
        return ResponseEntity.status(status).body(ApiResponse.failure(error));
    }
}
