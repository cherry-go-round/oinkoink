package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 신청 관리 목록(07)·신청 상세(07-6) 서류 카드의 진행률 HTTP 계약·문서. 회원은 JWT의 회원 id다.
 * Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "서류")
public interface DocumentProgressApi {

    @GetMapping("/api/me/housing-applications/{applicationId}/document-progress")
    @Operation(
        summary = "서류 준비 진행률(B22)",
        description = "지금 서류 단계의 사람별 체크 대상 중 준비 완료·MyMy 대체인 수를 전체와 출처별로 셉니다. 대상은 서류 목록(B20)과 "
            + "같습니다. 해당자 서류는 체크해야 세므로 해당자 서류 수(conditionalCount)를 따로 줍니다. 단계 근거(신청 상태·공고 "
            + "절차)와 그 단계의 제출 마감 일정을 함께 줍니다. 지금 단계에 서류가 없는지는 progress로 구분하고 "
            + "비율은 내리지 않습니다. 문장·D-day는 FE가 만듭니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "서류 준비 진행률",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = {
                    @ExampleObject(
                        name = "진행 중",
                        value = DocumentProgressExamples.READY
                    ),
                    @ExampleObject(
                        name = "서류 정보 없음",
                        value = DocumentProgressExamples.DOCUMENT_INFO_MISSING
                    )
                }
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = DocumentProgressExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 기록이거나 본인 기록이 아님. 숫자가 아닌 applicationId도 같다",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = DocumentProgressExamples.APPLICATION_NOT_FOUND)
            )
        )
    })
    ApiResponse<DocumentProgressResponse> getProgress(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "신청 기록 ID",
            example = "1024"
        )
        @PathVariable("applicationId")
        String applicationId
    );
}
