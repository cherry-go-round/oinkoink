package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.api;

import org.jspecify.annotations.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentDetailResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 서류 체크 화면(10)의 서류 목록과 발급 기준 상세(10-1)의 HTTP 계약·문서. 회원은 JWT의 회원 id다.
 * Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "서류")
public interface DocumentListApi {

    @GetMapping("/api/me/housing-applications/{applicationId}/documents")
    @Operation(
        summary = "서류 목록(B20)",
        description = "신청 상태로 정한 지금 서류 단계의 서류를 출처별로 묶어 내립니다. 서류마다 필수(REQUIRED)인지, "
            + "해당할 때만 내는 서류(CONDITIONAL)인지를 공고 추출의 서류 묶음으로 정하고, 판정 기록은 읽지 않습니다. "
            + "체크 항목(본인 또는 「세대원 수만큼」)과 저장한 체크 값을 함께 줍니다. 미리 보기는 응답의 nextStage를 stage로 "
            + "다시 요청합니다. 공고에 서류 정보가 없으면 documentInfo=MISSING과 원문 주소만 줍니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "서류 목록",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = {
                    @ExampleObject(
                        name = "목록",
                        value = DocumentListExamples.DOCUMENTS
                    ),
                    @ExampleObject(
                        name = "서류 정보 없음",
                        value = DocumentListExamples.MISSING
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
                examples = @ExampleObject(value = DocumentListExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 기록이거나 본인 기록이 아님. 숫자가 아닌 applicationId도 같다",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = DocumentListExamples.APPLICATION_NOT_FOUND)
            )
        )
    })
    ApiResponse<DocumentListResponse> findDocuments(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "신청 기록 ID",
            example = "1024"
        )
        @PathVariable("applicationId")
        String applicationId,
        @Parameter(description = "보여 줄 서류 단계. 없으면 신청 상태로 정한 지금 단계")
        @RequestParam(name = "stage")
        @Nullable DocumentStage stage
    );

    @GetMapping("/api/me/housing-applications/{applicationId}/documents/{requirementId}")
    @Operation(
        summary = "서류 발급 기준(B21)",
        description = "서류 하나의 발급처·발급 기준·온라인 발급·작성 요령·제출 방법·유의사항을 공고에 적힌 대로 내립니다. "
            + "공고일 기준이면 날짜로 바꾸고, 기준을 찾지 못하면 날짜를 만들지 않고 missing=true로 답합니다. "
            + "공고가 연결한 양식이 있으면 formFile에 A10 첨부 한 줄과 같은 파일 정보와 시작 쪽(pageFrom)을 담고, 없으면 null입니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "발급 기준",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = DocumentListExamples.DOCUMENT_DETAIL)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = DocumentListExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 기록·본인 기록이 아님(APPLICATION_NOT_FOUND), 직접 입력 기록이거나 현재 공고에 없는 요건"
                + "(DOCUMENT_REQUIREMENT_NOT_FOUND)",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = DocumentListExamples.REQUIREMENT_NOT_FOUND)
            )
        )
    })
    ApiResponse<DocumentDetailResponse> getDocument(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "신청 기록 ID",
            example = "1024"
        )
        @PathVariable("applicationId")
        String applicationId,
        @Parameter(
            description = "서류 요건 ID(목록의 requirementId)",
            example = "DR-M08-01"
        )
        @PathVariable("requirementId")
        String requirementId
    );
}
