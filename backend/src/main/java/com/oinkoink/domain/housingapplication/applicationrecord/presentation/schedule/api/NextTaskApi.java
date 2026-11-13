package com.oinkoink.domain.housingapplication.applicationrecord.presentation.schedule.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.NextTaskResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 신청 상세(07-6) 다음 할 일의 HTTP 계약·문서. 회원은 JWT의 회원 id다. Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "일정")
public interface NextTaskApi {

    @GetMapping("/api/me/housing-applications/{applicationId}/next-tasks")
    @Operation(
        summary = "다음 할 일(B17)",
        description = "신청 기록의 상태·제출 기록과 공고 현재 버전의 일정·공고 행동으로 상태 안내 코드와 기한을 정하고, "
            + "이 기록에 연결한 직접 추가 할 일을 합쳐 내립니다. 저장하지 않고 조회할 때마다 계산합니다. "
            + "전체 일정은 공고 일정(A16)을 그대로 씁니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "다음 할 일",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NextTaskExamples.NEXT_TASKS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NextTaskExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 기록이거나 본인 기록이 아님. 숫자가 아닌 applicationId도 같다",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NextTaskExamples.APPLICATION_NOT_FOUND)
            )
        )
    })
    ApiResponse<NextTaskResponse> getNextTasks(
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
