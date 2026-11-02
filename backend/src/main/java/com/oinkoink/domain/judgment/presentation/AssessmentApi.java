package com.oinkoink.domain.judgment.presentation;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import com.oinkoink.domain.judgment.application.AssessmentId;
import com.oinkoink.domain.judgment.application.dto.response.ConditionsResponse;
import com.oinkoink.domain.judgment.application.dto.response.RankingResponse;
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
 * 저장된 판정 기록의 신청 구분별 조회(A3 -251, A4 -356)의 HTTP 계약·입력 검증·문서. 판정 API를 부르지 않는다.
 * 회원은 JWT의 회원 id다. Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "판정", description = "공고 판정 결과 조회·기록·재사용")
public interface AssessmentApi {

    @GetMapping("/api/me/assessments/{assessmentId}/conditions")
    @Operation(summary = "선택 신청 구분의 조건별 판정(A3)",
        description = "A1·A2가 준 assessmentId로 판정 기록의 조건별 결과·순위 묶음·적용 기준·계약 단계 조건을 돌려줍니다. "
            + "판정을 다시 실행하지 않습니다. 화면 문장은 만들지 않고 코드·비교 재료만 줍니다.")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "조건별 판정",
            useReturnTypeSchema = true,
            content = @Content(mediaType = "application/json",
                examples = @ExampleObject(value = AssessmentExamples.CONDITIONS))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400", description = "assessmentId 모양 오류",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "로그인 필요",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeAssessmentExamples.UNAUTHORIZED))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404",
            description = "없는 판정 id, 본인 판정이 아님, 기록에 없는 신청 구분",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = AssessmentExamples.ASSESSMENT_RECORD_NOT_FOUND)))
    })
    ApiResponse<ConditionsResponse> getConditions(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "A1·A2 tracks[].assessmentId", example = "1024:AT-M08-youth-general")
        @PathVariable("assessmentId") @Pattern(regexp = AssessmentId.PATTERN) String assessmentId);

    @GetMapping("/api/me/assessments/{assessmentId}/ranking")
    @Operation(
        summary = "선택 신청 구분의 순위·가점(A4)",
        description = "A1·A2가 준 assessmentId로 판정 기록의 예상 순위, 순위를 정한 조건, 정보가 부족해 아직 확인하지 못한 "
            + "더 높은 순위를 돌려줍니다. 판정을 다시 실행하지 않습니다. 가점(points)은 판정 엔진 가점 계산 전까지 null입니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "순위·가점",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = AssessmentExamples.RANKING)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "assessmentId 모양 오류",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure")
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeAssessmentExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 판정 id, 본인 판정이 아님, 기록에 없는 신청 구분",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = AssessmentExamples.ASSESSMENT_RECORD_NOT_FOUND)
            )
        )
    })
    ApiResponse<RankingResponse> getRanking(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "A1·A2 tracks[].assessmentId",
            example = "1024:AT-M08-youth-general"
        )
        @PathVariable("assessmentId")
        @Pattern(regexp = AssessmentId.PATTERN)
        String assessmentId
    );
}
