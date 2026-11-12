package com.oinkoink.domain.notice.document.presentation.api;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.notice.detail.application.dto.response.NoticeFloorPlansResponse;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.domain.notice.document.application.dto.response.FileAccessResponse;
import com.oinkoink.domain.notice.document.application.dto.response.NoticeFilesResponse;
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
 * 공고 첨부 목록(A10)·평면도(A30, -628)·파일 열기(A9)·공고 근거(A8)의 HTTP 계약·입력 검증·문서(-301). 실행은
 * {@code NoticeEvidenceController}. 모두 로그인이 필요하다.
 */
@Tag(
    name = "공고 원문·근거",
    description = "공고 첨부 목록, 파일 서명 주소, 신청 구분·선정 방식·임대조건 근거"
)
public interface NoticeEvidenceApi {

    /** 추출 계약의 공고·문서·신청 구분·임대조건 id 모양 */
    String ID_PATTERN = "^[A-Za-z0-9_.-]{1,128}$";

    @GetMapping("/api/notices/{noticeId}/files")
    @Operation(
        summary = "공고 첨부 목록(A10)",
        description = "현재 공고 버전의 원문·첨부를 기관 첨부 순서대로 내립니다. openAction은 받은 PDF면 PDF_VIEWER, "
            + "받은 다른 형식이면 DOWNLOAD, 받지 않은 파일이면 EXTERNAL_LINK입니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "첨부 목록",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeEvidenceExamples.FILES)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeEvidenceExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<NoticeFilesResponse> getFiles(
        @Parameter(
            description = "공고 ID",
            example = "N-M08"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = ID_PATTERN)
        String noticeId
    );

    @GetMapping("/api/notices/{noticeId}/floor-plans")
    @Operation(
        summary = "공고 평면도 목록(A30)",
        description = "현재 공고 버전의 주택형별 평면도 이미지를 단지 이름 → 주택형 순서로 내립니다. 받은 이미지는 몇 분짜리 "
            + "서명 주소(imageUrl)를, 받지 못한 이미지는 imageUrl 없이 기관 원문 주소(sourceUrl)만 줍니다. 화면에는 "
            + "sourceName을 출처로 적고 sourceUrl을 원문 링크로 붙입니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "평면도 목록. 없으면 빈 목록",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeEvidenceExamples.FLOOR_PLANS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeEvidenceExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<NoticeFloorPlansResponse> getFloorPlans(
        @Parameter(
            description = "공고 ID",
            example = "N-LH-2015122300020995"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = ID_PATTERN)
        String noticeId
    );

    @GetMapping("/api/files/{fileId}/access")
    @Operation(
        summary = "파일 열기(A9)",
        description = "A10·A7·A8의 fileId로 몇 분짜리 서명 주소를 받습니다. 파일을 받지 않았거나 서명할 수 없으면 "
            + "available=false와 기관 원문 주소(sourceUrl)를 줍니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "파일 열기 정보",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = {
                    @ExampleObject(name = "열 수 있음", value = NoticeEvidenceExamples.FILE_ACCESS),
                    @ExampleObject(name = "열 수 없음", value = NoticeEvidenceExamples.FILE_UNAVAILABLE)
                }
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 파일",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeEvidenceExamples.FILE_NOT_FOUND)
            )
        )
    })
    ApiResponse<FileAccessResponse> getFileAccess(
        @Parameter(
            description = "문서 ID(A10 fileId)",
            example = "DOC-b40127b8ea0f0d07"
        )
        @PathVariable("fileId")
        @Pattern(regexp = ID_PATTERN)
        String fileId
    );

    @GetMapping("/api/notices/{noticeId}/evidences")
    @Operation(
        summary = "공고 근거(A8)",
        description = "사용자 판정과 무관한 공고 자체의 근거입니다. subjectType은 CONVERSION_RULE(subjectId=conversionRuleId)·"
            + "TRACK·SELECTION_METHOD(subjectId=trackId)·"
            + "RENT_CONDITION(subjectId=A17 rentConditionId)·"
            + "DUPLICATE_RESTRICTION(subjectId=B14 restrictionId)·"
            + "DOCUMENT_REQUIREMENT(subjectId=B20 requirementId). 항상 현재 공고 버전입니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "근거 목록",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeEvidenceExamples.EVIDENCES)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "잘못된 근거 대상(INVALID_SUBJECT)",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeEvidenceExamples.INVALID_SUBJECT)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고(NOTICE_NOT_FOUND) 또는 근거 대상 없음(SUBJECT_NOT_FOUND)",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = {
                    @ExampleObject(name = "대상 없음", value = NoticeEvidenceExamples.SUBJECT_NOT_FOUND),
                    @ExampleObject(name = "공고 없음", value = NoticeEvidenceExamples.NOTICE_NOT_FOUND)
                }
            )
        )
    })
    ApiResponse<EvidencesResponse> getNoticeEvidences(
        @Parameter(
            description = "공고 ID",
            example = "N-M08"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = ID_PATTERN)
        String noticeId,
        @Parameter(
            description = "근거 대상 종류 TRACK·SELECTION_METHOD·RENT_CONDITION·CONVERSION_RULE·DUPLICATE_RESTRICTION·"
                + "DOCUMENT_REQUIREMENT",
            example = "TRACK"
        )
        @RequestParam(name = "subjectType", required = false)
        @Nullable String subjectType,
        @Parameter(
            description = "근거 대상 ID",
            example = "AT-M08-youth-general"
        )
        @RequestParam(name = "subjectId", required = false)
        @Pattern(regexp = ID_PATTERN)
        @Nullable String subjectId
    );
}
