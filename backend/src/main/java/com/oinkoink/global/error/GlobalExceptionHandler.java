package com.oinkoink.global.error;

import java.util.ArrayList;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.beans.TypeMismatchException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.validation.ObjectError;
import org.springframework.validation.method.ParameterErrors;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletResponse;

/**
 * Spring MVC 상태·헤더를 보존하며 기술 예외를 공통 응답으로 바꾼다. 업무 전용 advice를 먼저 적용한다.
 */
@RestControllerAdvice
@Order(Ordered.LOWEST_PRECEDENCE)
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    @Override
    protected @Nullable ResponseEntity<Object> handleHttpRequestMethodNotSupported(
        HttpRequestMethodNotSupportedException exception, HttpHeaders headers, HttpStatusCode status,
        WebRequest request) {
        // 상위 구현의 PageNotFound WARN 대신 공통 처리기에서 INFO 한 건만 기록한다.
        return handleExceptionInternal(exception, null, headers, status, request);
    }

    @Override
    protected @Nullable ResponseEntity<Object> handleExceptionInternal(Exception exception, @Nullable Object body,
        HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ErrorCode code = findErrorCode(exception, status);
        List<InputError> errors = status.is4xxClientError() ? findInputErrors(exception) : List.of();
        ApiError error = new ApiError(code.name(), code.getMessage(), errors);
        ServletWebRequest servletRequest = (ServletWebRequest)request;
        HttpServletResponse response = servletRequest.getResponse();
        if (response != null && response.isCommitted()) {
            return null;
        }
        ApiErrorLogger.logError(error, status.value(), servletRequest.getRequest(), exception);
        HttpHeaders responseHeaders = new HttpHeaders();
        responseHeaders.putAll(headers);
        // 오류 계약은 JSON으로 고정한다. Accept가 JSON을 제외한 406 응답도 같은 오류 본문을 제공한다.
        responseHeaders.setContentType(MediaType.APPLICATION_JSON);
        return super.handleExceptionInternal(exception, ApiResponse.failure(error), responseHeaders, status, request);
    }

    @ExceptionHandler(Exception.class)
    public @Nullable ResponseEntity<Object> handleUnexpectedException(Exception exception, ServletWebRequest request) {
        return handleExceptionInternal(exception, null, new HttpHeaders(), HttpStatus.INTERNAL_SERVER_ERROR, request);
    }

    private static ErrorCode findErrorCode(Exception exception, HttpStatusCode status) {
        if (status.is5xxServerError()) {
            return ErrorCode.fromStatus(status.value());
        }
        return switch (exception) {
            case MethodArgumentNotValidException ignored -> ErrorCode.VALIDATION_FAILED;
            case HandlerMethodValidationException ignored -> ErrorCode.VALIDATION_FAILED;
            case MissingRequestHeaderException ignored -> ErrorCode.MISSING_REQUIRED_HEADER;
            case MissingServletRequestParameterException ignored -> ErrorCode.MISSING_REQUIRED_PARAMETER;
            case HttpMessageNotReadableException ignored -> ErrorCode.MALFORMED_REQUEST;
            case TypeMismatchException ignored -> ErrorCode.TYPE_MISMATCH;
            default -> ErrorCode.fromStatus(status.value());
        };
    }

    private static List<InputError> findInputErrors(Exception exception) {
        if (exception instanceof MethodArgumentNotValidException invalid) {
            return invalid.getBindingResult().getAllErrors().stream()
                .map(GlobalExceptionHandler::toInputError)
                .toList();
        }
        if (exception instanceof HandlerMethodValidationException invalid) {
            List<InputError> errors = new ArrayList<>();
            invalid.getParameterValidationResults().forEach(result -> {
                if (result instanceof ParameterErrors parameterErrors) {
                    parameterErrors.getAllErrors().forEach(error -> errors.add(toInputError(error)));
                } else {
                    String name = result.getMethodParameter().getParameterName();
                    result.getResolvableErrors().forEach(error -> errors.add(
                        InputError.from(name == null ? "argument" : name, error.getCodes())));
                }
            });
            return List.copyOf(errors);
        }
        return List.of();
    }

    private static InputError toInputError(ObjectError error) {
        String field = error instanceof FieldError fieldError ? fieldError.getField() : error.getObjectName();
        return InputError.from(field, error.getCodes());
    }
}
