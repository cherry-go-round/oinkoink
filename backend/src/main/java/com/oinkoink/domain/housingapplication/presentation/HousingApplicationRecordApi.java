package com.oinkoink.domain.housingapplication.presentation;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;

import com.oinkoink.domain.housingapplication.application.ApplicationCreatedResponse;
import com.oinkoink.domain.housingapplication.application.LinkedApplicationRequest;
import com.oinkoink.domain.housingapplication.application.ManualApplicationRequest;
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
 * 신청 기록 등록(07-3 ④, B10·B11 -310) HTTP 계약·입력 검증·문서. 실행은 {@link HousingApplicationRecordController}.
 */
@Tag(name = "신청 기록")
public interface HousingApplicationRecordApi {

    @PostMapping("/api/me/housing-applications")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(
        summary = "신청 기록 등록 — 공고 연결(B10)",
        description = "칸별 답(answerState ANSWERED·UNKNOWN·NOT_PROVIDED, 칸을 빼면 NOT_PROVIDED)과 신청 상태를 저장합니다. "
            + "선정순위 value는 B9 optionId입니다. terminationReason을 보내면 종료 목록 기록입니다. "
            + "판정을 실행하지 않고 A6 내 신청 구분도 바꾸지 않습니다. 같은 공고를 다시 등록할 수 있습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "201",
            description = "등록한 기록",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HousingApplicationRecordExamples.LINKED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "입력 상태와 값 불일치, 선정순위와 신청 구분 불일치",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationRecordExamples.VALIDATION_FAILED)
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
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "409",
            description = "정정공고로 고른 신청 구분·선정순위가 사라짐. B9를 다시 부른다",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationRecordExamples.OPTION_NOT_AVAILABLE)
            )
        )
    })
    ApiResponse<ApplicationCreatedResponse> createLinkedApplication(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Valid @RequestBody LinkedApplicationRequest request
    );

    @PostMapping("/api/me/housing-applications/manual")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(
        summary = "신청 기록 등록 — 직접 입력(B11)",
        description = "앱에 없는 공고의 공고명·공급기관·링크와 신청 상태를 저장합니다. 공고명은 앞뒤 공백을 지우고, 빈 공급기관·링크는 "
            + "null입니다. 링크는 http·https만 받습니다. terminationReason을 보내면 종료 목록 기록입니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "201",
            description = "등록한 기록",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HousingApplicationRecordExamples.MANUAL)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "공고명·상태 없음, 링크 형식 오류",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationRecordExamples.VALIDATION_FAILED)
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
    ApiResponse<ApplicationCreatedResponse> createManualApplication(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Valid @RequestBody ManualApplicationRequest request
    );
}
