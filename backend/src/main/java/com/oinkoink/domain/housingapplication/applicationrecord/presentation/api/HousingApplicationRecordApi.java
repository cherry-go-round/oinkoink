package com.oinkoink.domain.housingapplication.applicationrecord.presentation.api;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ApplicationCreatedResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.dto.ApplicationAnswersRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.dto.LinkedApplicationRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.dto.ManualApplicationRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.dto.ManualNoticeRequest;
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
 * 신청 기록 등록(07-3 ④, B10·B11 -310)·입력 내용 수정(B12·B13)·앱 기록 삭제(B7, -242) HTTP 계약·입력 검증·문서.
 * 실행은 {@code HousingApplicationRecordController}.
 */
@Tag(name = "신청 기록")
public interface HousingApplicationRecordApi {

    @PostMapping("/api/me/housing-applications")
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
    ResponseEntity<ApiResponse<ApplicationCreatedResponse>> createLinkedApplication(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Valid @RequestBody LinkedApplicationRequest request
    );

    @PostMapping("/api/me/housing-applications/manual")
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
    ResponseEntity<ApiResponse<ApplicationCreatedResponse>> createManualApplication(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Valid @RequestBody ManualApplicationRequest request
    );

    @PutMapping("/api/me/housing-applications/{applicationId}/answers")
    @Operation(
        summary = "입력 내용 수정 — 공고 연결(B12)",
        description = "신청자 유형·공급구분·선정순위 세 칸을 통째로 바꿉니다. 칸 모양·검사는 B10과 같고 공고 현재 버전의 B9 선택지로 "
            + "검사하며, 기록도 공고 현재 버전을 가리키게 바뀝니다. 상태·공고는 바꾸지 않습니다. 종료 기록도 고칠 수 있습니다. "
            + "같은 값이면 저장하지 않고 성공으로 답합니다. 종료 기록이 바뀌면 회원 입력 버전이 오릅니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "저장함. FE는 B3을 다시 부른다",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HousingApplicationRecordExamples.SUCCESS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "B10과 같은 입력 오류, 직접 입력 기록",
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
            description = "없는 기록이거나 본인 기록이 아님",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationRecordExamples.APPLICATION_NOT_FOUND)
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
    ApiResponse<Void> replaceApplicationAnswers(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @PathVariable String applicationId,
        @Valid @RequestBody ApplicationAnswersRequest request
    );

    @PutMapping("/api/me/housing-applications/{applicationId}/manual-notice")
    @Operation(
        summary = "입력 내용 수정 — 직접 입력(B13)",
        description = "공고명·공급기관·링크 세 칸을 통째로 바꿉니다. 검사는 B11과 같습니다. 상태는 바꾸지 않고 공고에 연결하지 "
            + "않습니다. 같은 값이면 저장하지 않고 성공으로 답합니다. 종료 기록이 바뀌면 회원 입력 버전이 오릅니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "저장함. FE는 B3을 다시 부른다",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HousingApplicationRecordExamples.SUCCESS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "공고명 없음, 링크 형식 오류, 공고 연결 기록",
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
            description = "없는 기록이거나 본인 기록이 아님",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationRecordExamples.APPLICATION_NOT_FOUND)
            )
        )
    })
    ApiResponse<Void> replaceManualNotice(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @PathVariable String applicationId,
        @Valid @RequestBody ManualNoticeRequest request
    );

    @DeleteMapping("/api/me/housing-applications/{applicationId}")
    @Operation(
        summary = "앱 기록 삭제(B7)",
        description = "종료 목록 기록만 지웁니다. 준비 항목·제출 기록·확인 안내 숨김도 함께 지워지고 회원 입력 버전이 오릅니다. "
            + "앱 기록만 지우며 「신청한 적 없음」으로 해석하지 않습니다. 삭제 확인 문구는 FE에 있습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "지움. FE는 종료 목록으로 돌아가 B2를 다시 부른다",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HousingApplicationRecordExamples.SUCCESS)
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
                examples = @ExampleObject(value = HousingApplicationRecordExamples.APPLICATION_NOT_FOUND)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "409",
            description = "진행 중 기록",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HousingApplicationRecordExamples.APPLICATION_NOT_CLOSED)
            )
        )
    })
    ApiResponse<Void> deleteApplication(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @PathVariable String applicationId
    );
}
