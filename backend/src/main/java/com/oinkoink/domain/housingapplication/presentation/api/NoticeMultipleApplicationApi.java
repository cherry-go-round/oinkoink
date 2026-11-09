package com.oinkoink.domain.housingapplication.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import com.oinkoink.domain.housingapplication.application.dto.response.MultipleApplicationNoticeResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Pattern;

/** 공고 상세 중복신청 안내(B14 -377)의 HTTP 계약·입력 검증·문서. 실행은 {@code NoticeMultipleApplicationController}. */
@Tag(name = "신청 기록", description = "회원이 실제로 신청한 공고의 기록")
public interface NoticeMultipleApplicationApi {
    String NOTICE_ID_PATTERN = "^[A-Za-z0-9_.-]{1,128}$";

    @GetMapping("/api/me/notices/{noticeId}/multiple-application-notices")
    @Operation(
        summary = "공고 상세 중복신청 안내(B14)",
        description = "본인의 진행 중 기록을 이 공고와 대조한 안내 전체입니다. 지금 신청 불가가 먼저입니다. "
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
                examples = @ExampleObject(value = NoticeMultipleApplicationExamples.NOTICES)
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
    ApiResponse<MultipleApplicationNoticeResponse> findNotices(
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
