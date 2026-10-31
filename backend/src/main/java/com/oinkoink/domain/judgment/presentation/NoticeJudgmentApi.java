package com.oinkoink.domain.judgment.presentation;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;

import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentResponse;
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
 * 판정 조회의 HTTP 계약·입력 검증·문서. Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "판정", description = "공고 판정 결과 조회·기록·재사용")
public interface NoticeJudgmentApi {

    // 공고 버전 id(예: NV-M08-1)와 사용자 id 모양. 사용자 id는 개발용 프로필 파일 이름이 되므로 경로 문자를 막는다
    String ID_PATTERN = "^[A-Za-z0-9_-]{1,64}$";

    @GetMapping("/api/notices/{noticeVersionId}/judgment")
    @Operation(summary = "공고 버전의 내 판정 결과 조회",
        description = "재사용 가능한 판정 기록이 없으면 새로 판정하고 성공한 결과를 저장합니다. "
            + "프로필·회원이 없으면 NOT_EVALUATED입니다. 엔진 실패는 HTTP 200의 FAILED로 반환하며, "
            + "FAILED·UPDATING일 때 이전 기록이 있으면 previousResult=true로 함께 제공합니다.")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
            description = "판정 결과. 업무 상태는 data.judgmentStatus로 구분합니다.", useReturnTypeSchema = true,
            content = @Content(mediaType = "application/json", examples = {
                @ExampleObject(name = "미입력", value = NoticeJudgmentExamples.NOT_EVALUATED),
                @ExampleObject(name = "판정 요청 시간 초과", value = NoticeJudgmentExamples.TIMEOUT)
            })),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400",
            description = "필수 사용자 헤더 누락 또는 ID 형식 오류",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeJudgmentExamples.MISSING_REQUIRED_HEADER))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404",
            description = "회원·프로필이 있는 요청에서 대상 공고 버전을 찾지 못함",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeJudgmentExamples.NOTICE_VERSION_NOT_FOUND))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "500",
            description = "예상하지 못한 서버 오류",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeJudgmentExamples.INTERNAL_SERVER_ERROR)))
    })
    ApiResponse<NoticeJudgmentResponse> getNoticeJudgment(
        @Parameter(description = "인증 도입 전 임시 사용자 ID. 개발용 프로필 예: minsu", example = "minsu")
        @RequestHeader("X-User-Id") @Pattern(regexp = ID_PATTERN) String userId,
        @Parameter(description = "공고 ID가 아닌 공고 버전 ID", example = "NV-M08-1")
        @PathVariable("noticeVersionId") @Pattern(regexp = ID_PATTERN) String noticeVersionId);
}
