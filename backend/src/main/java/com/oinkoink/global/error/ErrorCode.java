package com.oinkoink.global.error;

/**
 * HTTP 상태와 별도로 공개하는 기술 오류 코드. 업무 전용 코드는 해당 업무의 presentation에서 정의한다.
 */
public enum ErrorCode {
    VALIDATION_FAILED("입력값을 확인해 주세요."),
    MALFORMED_REQUEST("요청 본문을 읽을 수 없습니다."),
    MISSING_REQUIRED_HEADER("필수 요청 헤더가 없습니다."),
    MISSING_REQUIRED_PARAMETER("필수 요청 파라미터가 없습니다."),
    TYPE_MISMATCH("요청 값의 자료형이 올바르지 않습니다."),
    BAD_REQUEST("잘못된 요청입니다."),
    UNAUTHORIZED("로그인이 필요합니다."),
    TOKEN_EXPIRED("토큰이 만료되었습니다. 다시 로그인하거나 토큰을 재발급해 주세요."),
    FORBIDDEN("접근 권한이 없습니다."),
    RESOURCE_NOT_FOUND("요청한 리소스가 없습니다."),
    METHOD_NOT_ALLOWED("지원하지 않는 HTTP 메서드입니다."),
    UNSUPPORTED_MEDIA_TYPE("지원하지 않는 요청 콘텐츠 형식입니다."),
    NOT_ACCEPTABLE("요청한 응답 콘텐츠 형식을 제공할 수 없습니다."),
    PAYLOAD_TOO_LARGE("요청 본문이 허용된 크기를 초과했습니다."),
    REQUEST_REJECTED("요청을 처리할 수 없습니다."),
    SERVICE_UNAVAILABLE("일시적으로 요청을 처리할 수 없습니다."),
    INTERNAL_SERVER_ERROR("서버 오류가 발생했습니다.");

    private final String message;

    ErrorCode(String message) {
        this.message = message;
    }

    public String getMessage() {
        return message;
    }

    public static ErrorCode fromStatus(int status) {
        return switch (status) {
            case 400 -> BAD_REQUEST;
            case 404 -> RESOURCE_NOT_FOUND;
            case 405 -> METHOD_NOT_ALLOWED;
            case 406 -> NOT_ACCEPTABLE;
            case 413 -> PAYLOAD_TOO_LARGE;
            case 415 -> UNSUPPORTED_MEDIA_TYPE;
            case 503 -> SERVICE_UNAVAILABLE;
            default -> status >= 500 ? INTERNAL_SERVER_ERROR : REQUEST_REJECTED;
        };
    }
}
