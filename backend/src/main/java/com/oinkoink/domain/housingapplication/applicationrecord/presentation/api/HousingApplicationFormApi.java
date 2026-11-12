package com.oinkoink.domain.housingapplication.applicationrecord.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Pattern;

/**
 * 신청 기록 등록(07-3)의 입력 정보(B9 -241) HTTP 계약·입력 검증·문서. 실행은 {@code HousingApplicationFormController}.
 */
@Tag(
    name = "신청 기록",
    description = "회원이 실제로 신청한 공고의 기록"
)
public interface HousingApplicationFormApi {

    /** 추출 계약의 공고 id 모양 */
    String NOTICE_ID_PATTERN = "^[A-Za-z0-9_.-]{1,128}$";

    @GetMapping("/api/me/notices/{noticeId}/housing-application-form")
    @Operation(
        summary = "신청 기록 입력 정보(B9)",
        description = "07-3 ②의 신청자 유형·공급구분·선정순위 칸과 선택지, 추천값, ③에 쓸 신청 상태 구성(statusFlow)입니다. "
            + "추천은 내 신청 구분(A6)과 지금 기준 판정 기록(A1)으로 정하고 판정을 새로 실행하지 않습니다. "
            + "선정순위는 추천하지 않습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "입력 정보",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HousingApplicationFormExamples.FORM)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationFormExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationFormExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<HousingApplicationFormResponse> getHousingApplicationForm(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "공고 ID",
            example = "N-M08"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = NOTICE_ID_PATTERN)
        String noticeId
    );
}
