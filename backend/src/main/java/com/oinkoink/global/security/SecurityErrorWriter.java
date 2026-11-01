package com.oinkoink.global.security;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

import org.springframework.http.MediaType;

import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.error.ErrorCode;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.ObjectMapper;

/**
 * 인증·인가 실패를 공통 응답(-53)으로 내려준다. GlobalExceptionHandler가 닿지 않는 Security 필터 경계에서 쓴다.
 *
 * <p>오류 본문·로깅 형식은 HTTP 예외 처리와 같게 유지한다(ApiErrorLogger로 한 번 기록, JSON 고정).
 */
public class SecurityErrorWriter {

    private final ObjectMapper objectMapper;

    public SecurityErrorWriter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public void write(HttpServletRequest request, HttpServletResponse response, int status, ErrorCode code,
        Exception exception) throws IOException {
        if (response.isCommitted()) {
            return;
        }
        ApiError error = new ApiError(code.name(), code.getMessage(), List.of());
        ApiErrorLogger.logError(error, status, request, exception);
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(objectMapper.writeValueAsString(ApiResponse.failure(error)));
    }
}
