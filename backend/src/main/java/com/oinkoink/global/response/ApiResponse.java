package com.oinkoink.global.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.oinkoink.global.error.ApiError;

/**
 * 공개 API의 HTTP 응답. 업무 결과와 외부 클라이언트 계약은 이 타입으로 감싸지 않는다.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(boolean success, T data, ApiError error) {

    public static <T> ApiResponse<T> success(T data) {
        return new ApiResponse<>(true, data, null);
    }

    public static ApiResponse<Void> failure(ApiError error) {
        return new ApiResponse<>(false, null, error);
    }
}
