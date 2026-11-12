package com.oinkoink.domain.housingapplication.applicationrecord.presentation.multipleapplication.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.api.HousingApplicationFormExamples;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;

/** 신청 기록 카드 중복신청 안내(B15 -376)의 HTTP 계약·문서. 실행은 {@code MultipleApplicationGuidanceController}. */
@Tag(name = "신청 기록", description = "회원이 실제로 신청한 공고의 기록")
public interface MultipleApplicationGuidanceApi {
    @GetMapping("/api/me/housing-applications/multiple-application-notices")
    @Operation(
        summary = "신청 기록 카드 중복신청 안내(B15)",
        description = "본인의 진행 중 기록 전체에 대한 안내입니다. 지금 신청 불가가 먼저이며, 카드에는 기록별 첫 항목을 씁니다. "
            + "문장은 FE가 wording과 값으로 만듭니다. "
            + "빈 목록은 제한 없음의 확정이 아니며 판정 결과와 신청 버튼에 영향을 주지 않습니다. "
            + "근거는 sourceNoticeId·restrictionId로 A8 DUPLICATE_RESTRICTION을 엽니다. "
            + "SAME_NOTICE_DATE는 recordNoticeId·recordNoticeDate로 신청 기록 공고를 구분합니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "안내 목록",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeMultipleApplicationExamples.RECORDS)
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
        )
    })
    ApiResponse<MultipleApplicationGuidanceResponse> findActiveNotices(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId
    );
}
