package com.oinkoink.domain.housingapplication.applicationrecord.presentation.status.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.SubmissionStage;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.api.HousingApplicationFormExamples;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.status.dto.StatusChangeRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/**
 * 신청 상태 변경(07-1, B4)·제출 기록(07-6 「제출했어요」, B5)·제출 취소(B6)의 HTTP 계약·입력 검증·문서. 실행은
 * {@code HousingApplicationStatusController}.
 */
@Tag(name = "신청 기록")
public interface HousingApplicationStatusApi {

    @PutMapping("/api/me/housing-applications/{applicationId}/status")
    @Operation(
        summary = "신청 상태 변경(B4)",
        description = "그 기록 절차의 진행 상태로 바꾸거나, status=CLOSED와 terminationReason으로 종료 목록으로 옮깁니다. "
            + "중간 단계를 건너뛸 수 있고 종료 기록도 받습니다. CLOSED는 상태로 저장하지 않고 완료 여부·사유로 표현하며, "
            + "계약 완료 종료(CONTRACT_COMPLETED)는 지금 상태가 CONTRACTED일 때만 받고 사유를 비웁니다. "
            + "값이 실제로 바뀔 때만 회원 입력 버전이 오르고, 판정·중복 대조는 돌리지 않습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "저장함. FE는 B3을 다시 부른다",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HousingApplicationStatusExamples.SUCCESS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "status 없음, CLOSED인데 사유 없음, CLOSED가 아닌데 사유 있음",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationStatusExamples.VALIDATION_FAILED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "그 공고 절차에 없는 상태, CONTRACTED가 아닌데 CONTRACT_COMPLETED",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationStatusExamples.STATUS_NOT_IN_FLOW)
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
            description = "없는 기록이거나 본인 기록이 아님",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationStatusExamples.APPLICATION_NOT_FOUND)
            )
        )
    })
    ApiResponse<Void> changeStatus(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @PathVariable String applicationId,
        @Valid @RequestBody StatusChangeRequest request
    );

    @PutMapping("/api/me/housing-applications/{applicationId}/submissions/{stage}")
    @Operation(
        summary = "제출 기록(B5)",
        description = "「제출했어요」. 신청 상태가 아니라 제출 사실을 기록합니다. 본문은 없고 한 기록·한 단계에 1건입니다. "
            + "이미 있으면 그대로 성공이고, 새로 기록하면 회원 입력 버전이 오릅니다. 실제 제출일은 null로 둡니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "기록함. FE는 B3을 다시 부른다",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HousingApplicationStatusExamples.SUCCESS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "모르는 stage",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationStatusExamples.VALIDATION_FAILED)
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
            description = "없는 기록이거나 본인 기록이 아님",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationStatusExamples.APPLICATION_NOT_FOUND)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "409",
            description = "종료 목록 기록",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationStatusExamples.APPLICATION_CLOSED)
            )
        )
    })
    ApiResponse<Void> recordSubmission(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @PathVariable String applicationId,
        @PathVariable SubmissionStage stage
    );

    @DeleteMapping("/api/me/housing-applications/{applicationId}/submissions/{stage}")
    @Operation(
        summary = "제출 취소(B6)",
        description = "제출 기록을 되돌립니다. 앱 기록만 바뀌고 기관 제출은 취소되지 않습니다(문구는 FE 고정). 기록이 없어도 "
            + "성공이고, 지우면 회원 입력 버전이 오릅니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "되돌림. FE는 B3을 다시 부른다",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HousingApplicationStatusExamples.SUCCESS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "모르는 stage",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationStatusExamples.VALIDATION_FAILED)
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
            description = "없는 기록이거나 본인 기록이 아님",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationStatusExamples.APPLICATION_NOT_FOUND)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "409",
            description = "종료 목록 기록",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationStatusExamples.APPLICATION_CLOSED)
            )
        )
    })
    ApiResponse<Void> cancelSubmission(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @PathVariable String applicationId,
        @PathVariable SubmissionStage stage
    );
}
