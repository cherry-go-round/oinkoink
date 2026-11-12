package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentStageNotCurrentException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.MyMyNotAvailableException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationClosedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStageSubmittedException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.response.ApiResponse;

@RestControllerAdvice(assignableTypes = DocumentCheckController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class DocumentCheckExceptionHandler {
    @ExceptionHandler(ApplicationNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleApplicationNotFound(ApplicationNotFoundException exception) {
        return failure(HttpStatus.NOT_FOUND, "APPLICATION_NOT_FOUND", "신청 기록이 없습니다.");
    }

    @ExceptionHandler(DocumentRequirementNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleRequirementNotFound(DocumentRequirementNotFoundException exception) {
        return failure(HttpStatus.NOT_FOUND, "DOCUMENT_REQUIREMENT_NOT_FOUND", "서류 요건이 없습니다.");
    }

    @ExceptionHandler(ApplicationClosedException.class)
    public ResponseEntity<ApiResponse<Void>> handleApplicationClosed(ApplicationClosedException exception) {
        return failure(HttpStatus.CONFLICT, "APPLICATION_CLOSED", "종료한 신청 기록의 서류 체크는 바꿀 수 없습니다.");
    }

    @ExceptionHandler(DocumentStageNotCurrentException.class)
    public ResponseEntity<ApiResponse<Void>> handleStageNotCurrent(DocumentStageNotCurrentException exception) {
        return failure(HttpStatus.CONFLICT, "DOCUMENT_STAGE_NOT_CURRENT", "지금 서류 단계의 체크만 저장할 수 있습니다.");
    }

    @ExceptionHandler(DocumentStageSubmittedException.class)
    public ResponseEntity<ApiResponse<Void>> handleStageSubmitted(DocumentStageSubmittedException exception) {
        return failure(HttpStatus.CONFLICT, "DOCUMENT_STAGE_SUBMITTED", "제출한 단계의 서류 체크는 바꿀 수 없습니다.");
    }

    @ExceptionHandler(MyMyNotAvailableException.class)
    public ResponseEntity<ApiResponse<Void>> handleMyMyNotAvailable(MyMyNotAvailableException exception) {
        return failure(HttpStatus.CONFLICT, "MYMY_NOT_AVAILABLE", "MyMy로 대체할 수 없는 서류입니다.");
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidInput(IllegalArgumentException exception) {
        return failure(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "서류 체크 입력값을 확인해 주세요.");
    }

    private static ResponseEntity<ApiResponse<Void>> failure(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).body(ApiResponse.failure(ApiError.of(code, message)));
    }
}
