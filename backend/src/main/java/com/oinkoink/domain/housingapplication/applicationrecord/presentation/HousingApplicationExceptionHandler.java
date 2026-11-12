package com.oinkoink.domain.housingapplication.applicationrecord.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationOptionNotAvailableException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationClosedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationNotClosedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.StatusNotInFlowException;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.multipleapplication.NoticeMultipleApplicationController;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.status.HousingApplicationStatusController;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.error.ErrorCode;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 신청 기록 API의 업무 예외를 HTTP 오류로 변환한다. 없는 공고는 판정·공고 상세 API와 같은 {@code NOTICE_NOT_FOUND}다.
 */
@RestControllerAdvice(assignableTypes = {HousingApplicationFormController.class,
    NoticeMultipleApplicationController.class, HousingApplicationRecordController.class,
    HousingApplicationStatusController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class HousingApplicationExceptionHandler {

    @ExceptionHandler(NoticeDetailNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNoticeNotFound(NoticeDetailNotFoundException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("NOTICE_NOT_FOUND", "공고가 없습니다."), HttpStatus.NOT_FOUND, request, exception);
    }

    /** 오류 설명에는 보낸 값을 담지 않는다 */
    @ExceptionHandler(InvalidApplicationRecordException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidRecord(InvalidApplicationRecordException exception,
        HttpServletRequest request) {
        return respond(ApiError.of(ErrorCode.VALIDATION_FAILED.name(), ErrorCode.VALIDATION_FAILED.getMessage()),
            HttpStatus.BAD_REQUEST, request, exception);
    }

    @ExceptionHandler(ApplicationOptionNotAvailableException.class)
    public ResponseEntity<ApiResponse<Void>> handleOptionNotAvailable(
        ApplicationOptionNotAvailableException exception, HttpServletRequest request) {
        return respond(ApiError.of("OPTION_NOT_AVAILABLE", "공고 정정으로 없어진 선택지입니다."), HttpStatus.CONFLICT,
            request, exception);
    }

    /** 다른 회원의 기록인지 드러내지 않도록 없는 기록과 같게 답한다(B3과 같음) */
    @ExceptionHandler(ApplicationNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleApplicationNotFound(ApplicationNotFoundException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("APPLICATION_NOT_FOUND", "신청 기록이 없습니다."), HttpStatus.NOT_FOUND, request,
            exception);
    }

    @ExceptionHandler(ApplicationNotClosedException.class)
    public ResponseEntity<ApiResponse<Void>> handleApplicationNotClosed(ApplicationNotClosedException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("APPLICATION_NOT_CLOSED", "종료한 기록만 지울 수 있습니다."), HttpStatus.CONFLICT,
            request, exception);
    }

    @ExceptionHandler(StatusNotInFlowException.class)
    public ResponseEntity<ApiResponse<Void>> handleStatusNotInFlow(StatusNotInFlowException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("STATUS_NOT_IN_FLOW", "그 공고 절차에 없는 상태입니다."), HttpStatus.BAD_REQUEST,
            request, exception);
    }

    @ExceptionHandler(ApplicationClosedException.class)
    public ResponseEntity<ApiResponse<Void>> handleApplicationClosed(ApplicationClosedException exception,
        HttpServletRequest request) {
        return respond(ApiError.of("APPLICATION_CLOSED", "종료한 기록은 제출 기록을 바꿀 수 없습니다."),
            HttpStatus.CONFLICT, request, exception);
    }

    private static ResponseEntity<ApiResponse<Void>> respond(ApiError error, HttpStatus status,
        HttpServletRequest request, Exception exception) {
        ApiErrorLogger.logError(error, status.value(), request, exception);
        return ResponseEntity.status(status).body(ApiResponse.failure(error));
    }
}
