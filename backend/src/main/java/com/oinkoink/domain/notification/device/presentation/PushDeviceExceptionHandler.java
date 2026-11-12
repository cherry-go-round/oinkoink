package com.oinkoink.domain.notification.device.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.member.session.application.exception.InvalidRefreshTokenException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.response.ApiResponse;

@RestControllerAdvice(assignableTypes = PushDeviceController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class PushDeviceExceptionHandler {
    @ExceptionHandler(InvalidRefreshTokenException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidSession(InvalidRefreshTokenException exception) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
            .body(ApiResponse.failure(ApiError.of("REFRESH_TOKEN_INVALID", "로그인이 만료되었습니다. 다시 로그인해 주세요.")));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiResponse<Void>> handleForbidden(AccessDeniedException exception) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
            .body(ApiResponse.failure(ApiError.of("FORBIDDEN", "기기 등록 요청을 처리할 수 없습니다.")));
    }
}
