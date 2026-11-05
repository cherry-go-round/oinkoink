package com.oinkoink.global.error;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * 클라이언트 분기용 코드와 공개 가능한 설명. 예외 메시지나 거절된 값은 포함하지 않는다.
 */
public record ApiError(String code, String message,
    @JsonInclude(JsonInclude.Include.NON_EMPTY) List<InputError> errors) {

    public static ApiError of(String code, String message) {
        return new ApiError(code, message, List.of());
    }
}
