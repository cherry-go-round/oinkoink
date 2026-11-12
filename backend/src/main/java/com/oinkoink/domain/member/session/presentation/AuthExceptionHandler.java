package com.oinkoink.domain.member.session.presentation;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.member.member.application.exception.RequiredTermsNotAgreedException;
import com.oinkoink.domain.member.member.application.exception.UnknownTermException;
import com.oinkoink.domain.member.session.application.exception.AuthProviderUnavailableException;
import com.oinkoink.domain.member.session.application.exception.InvalidRefreshTokenException;
import com.oinkoink.domain.member.session.application.exception.InvalidSignupTokenException;
import com.oinkoink.domain.member.session.application.exception.KakaoLoginFailedException;
import com.oinkoink.domain.member.session.application.exception.LoginIdDuplicatedException;
import com.oinkoink.domain.member.session.application.exception.PasswordLoginFailedException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.error.ErrorCode;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 인증 업무의 예외를 HTTP 오류로 변환한다. 업무 예외를 global에 의존시키지 않는다.
 */
@RestControllerAdvice(assignableTypes = AuthController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class AuthExceptionHandler {

    @ExceptionHandler(KakaoLoginFailedException.class)
    public ResponseEntity<ApiResponse<Void>> handleKakaoLoginFailed(KakaoLoginFailedException exception,
        HttpServletRequest request) {
        return respond("KAKAO_LOGIN_FAILED", "카카오 로그인에 실패했습니다. 다시 시도해 주세요.",
            HttpStatus.UNAUTHORIZED, request, exception);
    }

    @ExceptionHandler(PasswordLoginFailedException.class)
    public ResponseEntity<ApiResponse<Void>> handlePasswordLoginFailed(PasswordLoginFailedException exception,
        HttpServletRequest request) {
        return respond("LOGIN_FAILED", "아이디 또는 비밀번호가 일치하지 않습니다.",
            HttpStatus.UNAUTHORIZED, request, exception);
    }

    @ExceptionHandler(LoginIdDuplicatedException.class)
    public ResponseEntity<ApiResponse<Void>> handleLoginIdDuplicated(LoginIdDuplicatedException exception,
        HttpServletRequest request) {
        return respond("LOGIN_ID_DUPLICATED", "이미 사용 중인 아이디입니다.",
            HttpStatus.CONFLICT, request, exception);
    }

    @ExceptionHandler(InvalidRefreshTokenException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidRefreshToken(InvalidRefreshTokenException exception,
        HttpServletRequest request) {
        return respond("REFRESH_TOKEN_INVALID", "로그인이 만료되었습니다. 다시 로그인해 주세요.",
            HttpStatus.UNAUTHORIZED, request, exception);
    }

    @ExceptionHandler(InvalidSignupTokenException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidSignupToken(InvalidSignupTokenException exception,
        HttpServletRequest request) {
        return respond("SIGNUP_TOKEN_INVALID", "가입 가능 시간이 지났습니다. 카카오 로그인부터 다시 해 주세요.",
            HttpStatus.UNAUTHORIZED, request, exception);
    }

    @ExceptionHandler(RequiredTermsNotAgreedException.class)
    public ResponseEntity<ApiResponse<Void>> handleRequiredTermsNotAgreed(RequiredTermsNotAgreedException exception,
        HttpServletRequest request) {
        return respond("REQUIRED_TERMS_NOT_AGREED", "필수 약관에 모두 동의해야 가입할 수 있습니다.",
            HttpStatus.BAD_REQUEST, request, exception);
    }

    @ExceptionHandler(UnknownTermException.class)
    public ResponseEntity<ApiResponse<Void>> handleUnknownTerm(UnknownTermException exception,
        HttpServletRequest request) {
        return respond(ErrorCode.VALIDATION_FAILED.name(), ErrorCode.VALIDATION_FAILED.getMessage(),
            HttpStatus.BAD_REQUEST, request, exception);
    }

    @ExceptionHandler(AuthProviderUnavailableException.class)
    public ResponseEntity<ApiResponse<Void>> handleAuthProviderUnavailable(AuthProviderUnavailableException exception,
        HttpServletRequest request) {
        return respond(ErrorCode.SERVICE_UNAVAILABLE.name(), ErrorCode.SERVICE_UNAVAILABLE.getMessage(),
            HttpStatus.SERVICE_UNAVAILABLE, request, exception);
    }

    private static ResponseEntity<ApiResponse<Void>> respond(String code, String message, HttpStatus status,
        HttpServletRequest request, Exception exception) {
        ApiError error = ApiError.of(code, message);
        ApiErrorLogger.logError(error, status.value(), request, exception);
        return ResponseEntity.status(status).body(ApiResponse.failure(error));
    }
}
