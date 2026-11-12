package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.response.ApiResponse;

/** 서류 목록(B20)·발급 기준(B21)·준비 진행률(B22)의 업무 예외를 HTTP 오류로 바꾼다. 서류 체크(B16)와 같은 코드를 쓴다. */
@RestControllerAdvice(assignableTypes = {DocumentListController.class, DocumentProgressController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class DocumentListExceptionHandler {
    @ExceptionHandler(ApplicationNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleApplicationNotFound(ApplicationNotFoundException exception) {
        return failure("APPLICATION_NOT_FOUND", "신청 기록이 없습니다.");
    }

    @ExceptionHandler(DocumentRequirementNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleRequirementNotFound(DocumentRequirementNotFoundException exception) {
        return failure("DOCUMENT_REQUIREMENT_NOT_FOUND", "서류 요건이 없습니다.");
    }

    private static ResponseEntity<ApiResponse<Void>> failure(String code, String message) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ApiResponse.failure(ApiError.of(code, message)));
    }
}
