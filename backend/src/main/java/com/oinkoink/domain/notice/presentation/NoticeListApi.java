package com.oinkoink.domain.notice.presentation;

import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.RequestHeader;

import com.oinkoink.domain.notice.application.NoticeFilterOptions;
import com.oinkoink.domain.notice.application.NoticeListResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;

@Tag(name = "공고 목록", description = "현재 공고 목록·검색·6축 필터")
public interface NoticeListApi {

    @GetMapping("/api/notices")
    @Operation(summary = "공고 목록 검색", description = "축 안 OR, 축 사이 AND. 0부터 시작하는 20개 페이지입니다. "
        + "판정 요청 실패도 HTTP 200이며 judgmentAvailability와 resultFilterEnabled로 구별합니다.")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", useReturnTypeSchema = true,
        content = @Content(mediaType = "application/json",
            examples = @ExampleObject(name = "빈 목록", value = NoticeListExamples.EMPTY)))
    ApiResponse<NoticeListResponse> findNotices(@Valid @ParameterObject @ModelAttribute NoticeSearchRequest request,
        @RequestHeader(name = "X-User-Id", required = false)
        @Pattern(regexp = "^[A-Za-z0-9_-]{1,64}$") @Nullable String userId);

    @GetMapping("/api/notices/filter-options")
    @Operation(summary = "공고 필터 선택지 조회", description = "공고가 있는 공급유형과 공통 지역 사전을 반환합니다.")
    ApiResponse<NoticeFilterOptions> findFilterOptions();
}
