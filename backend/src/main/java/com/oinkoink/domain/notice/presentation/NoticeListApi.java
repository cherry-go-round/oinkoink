package com.oinkoink.domain.notice.presentation;

import org.springdoc.core.annotations.ParameterObject;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;

import com.oinkoink.domain.notice.application.NoticeCountResponse;
import com.oinkoink.domain.notice.application.NoticeFilterChoices;
import com.oinkoink.domain.notice.application.NoticePageResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/** 목록·선택지·건수의 HTTP 계약과 문서. 실행은 {@link NoticeListController}가 담당한다. */
@Tag(
    name = "공고 목록",
    description = "현재 공고 목록·검색·6축 필터"
)
public interface NoticeListApi {

    @GetMapping("/api/notices")
    @Operation(
        summary = "공고 목록 검색",
        description = "축 안 OR, 축 사이 AND. 0부터 시작하는 최대 20개 페이지입니다. "
            + "회원은 JWT로 식별하며 판정 요청 실패도 HTTP 200입니다. resultFilter와 assessment로 구별합니다."
    )
    @io.swagger.v3.oas.annotations.responses.ApiResponse(
        responseCode = "200",
        useReturnTypeSchema = true,
        content = @Content(
            mediaType = "application/json",
            examples = @ExampleObject(
                name = "빈 목록",
                value = NoticeListExamples.EMPTY
            )
        )
    )
    ApiResponse<NoticePageResponse> findNotices(
        @Valid
        @ParameterObject
        @ModelAttribute
        NoticeSearchRequest request,
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId
    );

    @GetMapping("/api/notices/filter-options")
    @Operation(
        summary = "공고 필터 선택지 조회",
        description = "노출 범위에 공고가 있는 기관·표시 유형·신청자 유형입니다."
    )
    ApiResponse<NoticeFilterChoices> findFilterOptions();

    @GetMapping("/api/notices/count")
    @Operation(
        summary = "공고 필터 건수(A13)",
        description = "목록과 같은 필터를 적용한 전체 건수입니다."
    )
    ApiResponse<NoticeCountResponse> countNotices(
        @Valid
        @ParameterObject
        @ModelAttribute
        NoticeSearchRequest request,
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId
    );
}
