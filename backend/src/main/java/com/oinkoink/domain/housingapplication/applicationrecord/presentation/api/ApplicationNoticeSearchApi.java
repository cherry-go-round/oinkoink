package com.oinkoink.domain.housingapplication.applicationrecord.presentation.api;

import org.springdoc.core.annotations.ParameterObject;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ApplicationNoticeSearchResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.dto.ApplicationNoticeSearchRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/** 신청 기록용 공고 검색의 HTTP 계약과 문서. 실행은 {@code ApplicationNoticeSearchController}가 담당한다. */
@Tag(
    name = "신청 기록",
    description = "신청 기록 등록(07-3)"
)
public interface ApplicationNoticeSearchApi {

    @GetMapping("/api/me/housing-applications/notice-search")
    @Operation(
        summary = "신청 기록용 공고 검색(B8)",
        description = "로그인 필요. 마감·취소 공고도 기간 제한 없이 찾습니다. 공고명(모든 공고 버전)·공급기관명·지역명 "
            + "부분 일치, 공고일 최신순(모르면 맨 뒤), 0부터 시작하는 최대 20개 페이지입니다. "
            + "recordedCount는 이 회원의 공고 연결 신청 기록 수이며 종료 기록도 셉니다."
    )
    @io.swagger.v3.oas.annotations.responses.ApiResponse(
        responseCode = "200",
        useReturnTypeSchema = true,
        content = @Content(
            mediaType = "application/json",
            examples = @ExampleObject(
                name = "검색 결과",
                value = ApplicationNoticeSearchExamples.RESULT
            )
        )
    )
    @io.swagger.v3.oas.annotations.responses.ApiResponse(
        responseCode = "400",
        description = "VALIDATION_FAILED: 빈 검색어, 범위 밖 page·size"
    )
    @io.swagger.v3.oas.annotations.responses.ApiResponse(
        responseCode = "401",
        description = "인증 필요"
    )
    ApiResponse<ApplicationNoticeSearchResponse> findNotices(
        @Valid
        @ParameterObject
        @ModelAttribute
        ApplicationNoticeSearchRequest request,
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId
    );
}
