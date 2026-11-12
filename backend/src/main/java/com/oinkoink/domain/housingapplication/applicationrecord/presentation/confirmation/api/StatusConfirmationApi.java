package com.oinkoink.domain.housingapplication.applicationrecord.presentation.confirmation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.confirmation.dto.ConfirmationHideRequest;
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
 * 지난 일정의 상태 확인 건(07-5·홈 알림 「확인할 것」, B18)과 숨김 저장(B19)의 HTTP 계약·문서. 회원은 JWT의 회원 id다.
 * Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "신청 기록")
public interface StatusConfirmationApi {

    @GetMapping("/api/me/housing-applications/status-confirmations")
    @Operation(
        summary = "상태 확인 건 목록(B18)",
        description = "공고상 확정 일정이 지났는데 결과·제출을 기록하지 않은 진행 중 신청을 찾아 묻습니다. 날짜가 지났다고 "
            + "상태를 바꾸지 않습니다. 답은 options의 저장 방법대로 B4·B5로 저장하며, 저장 뒤 다시 부르면 그 건은 빠집니다. "
            + "숨긴 건은 내리지 않습니다. 정정 건은 이 목록에 없습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "상태 확인 건 목록. 없으면 items가 빈 배열",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = StatusConfirmationExamples.CONFIRMATIONS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = StatusConfirmationExamples.UNAUTHORIZED)
            )
        )
    })
    ApiResponse<StatusConfirmationResponse> findConfirmations(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId
    );

    @PutMapping("/api/me/housing-applications/{applicationId}/status-confirmations/hidden")
    @Operation(
        summary = "상태 확인 건 숨김(B19)",
        description = "확인 건 하나를 오늘(KST) 하루 숨기거나(TODAY) 다시 보지 않습니다(PERMANENT). 정정으로 날짜만 바뀌면 "
            + "같은 확인 건이라 숨김이 유지되고, 상태가 바뀐 뒤의 확인 건은 따로 숨깁니다. 상태는 바꾸지 않습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "저장함",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = StatusConfirmationExamples.SUCCESS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "확인 건 표에 없는 키, hide 없음",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = StatusConfirmationExamples.VALIDATION_FAILED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = StatusConfirmationExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 기록이거나 본인 기록이 아님. 숫자가 아닌 applicationId도 같다",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = StatusConfirmationExamples.APPLICATION_NOT_FOUND)
            )
        )
    })
    ApiResponse<Void> hideConfirmation(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "신청 기록 ID",
            example = "1024"
        )
        @PathVariable("applicationId")
        String applicationId,
        @Valid
        @RequestBody
        ConfirmationHideRequest request
    );
}
