package com.oinkoink.domain.judgment.assessment.presentation.api;

import org.jspecify.annotations.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.judgment.assessment.application.AssessmentId;
import com.oinkoink.domain.judgment.assessment.application.dto.response.ConditionsResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse;
import com.oinkoink.domain.judgment.directcheck.application.dto.response.DirectCheckResponse;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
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
 * 저장된 판정 기록의 신청 구분별 조회(A3 -251, A4 -356, A7 -301)와 직접 확인 체크(A31·A32 -665)의 HTTP 계약·입력 검증·문서.
 * 판정 API를 부르지 않는다. 회원은 JWT의 회원 id다. Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "판정", description = "공고 판정 결과 조회·기록·재사용")
public interface AssessmentApi {

    /** A3 {@code conditionId}(규칙의 원천 id, {@code assessment_rule.source_rule_id} 최대 128자)의 모양 */
    String CONDITION_ID_PATTERN = "^[A-Za-z0-9_.-]{1,128}$";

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

    @GetMapping("/api/me/assessments/{assessmentId}/evidences")
    @Operation(
        summary = "내 판정 근거(A7)",
        description = "판정에 실제로 쓴 근거 조항입니다. subjectType은 CONDITION·POST_APPLY_CONDITION(subjectId=A3 conditionId)·"
            + "RANK(subjectId 없음)·POINTS_ITEM(subjectId=가점 항목 id). 판정 기록 당시 공고 버전의 근거이고, 그 버전이 "
            + "지금 버전이 아니면 isPreviousNotice=true입니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "근거 목록",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = AssessmentExamples.EVIDENCES)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "잘못된 근거 대상(INVALID_SUBJECT) 또는 assessmentId 모양 오류",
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
            description = "판정 기록 없음(ASSESSMENT_RECORD_NOT_FOUND) 또는 근거 대상 없음(SUBJECT_NOT_FOUND)",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = AssessmentExamples.ASSESSMENT_RECORD_NOT_FOUND)
            )
        )
    })
    ApiResponse<EvidencesResponse> getEvidences(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "A1·A2 tracks[].assessmentId",
            example = "1024:AT-M08-youth-general"
        )
        @PathVariable("assessmentId")
        @Pattern(regexp = AssessmentId.PATTERN)
        String assessmentId,
        @Parameter(
            description = "근거 대상 종류 CONDITION·POST_APPLY_CONDITION·RANK·POINTS_ITEM",
            example = "CONDITION"
        )
        @RequestParam(name = "subjectType", required = false)
        @Nullable String subjectType,
        @Parameter(
            description = "근거 대상 ID. RANK는 생략",
            example = "R-M08-09"
        )
        @RequestParam(name = "subjectId", required = false)
        @Pattern(regexp = "^[A-Za-z0-9_.-]{1,128}$")
        @Nullable String subjectId
    );

    @PutMapping("/api/me/assessments/{assessmentId}/direct-checks/{conditionId}")
    @Operation(
        summary = "직접 확인 조건 「해당 없음」 체크(A31)",
        description = "A3 직접 확인 줄(reasonCode DIRECT_CHECK)에 「해당 없음」 체크를 저장합니다. 이미 체크했으면 그대로 두고 "
            + "같은 응답을 줍니다. 판정 결과는 바뀌지 않습니다. 체크는 판정 기록의 공고 버전에 묶여 정정공고에는 넘어가지 "
            + "않습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "체크함",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = AssessmentExamples.DIRECT_CHECKED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "assessmentId·conditionId 모양 오류",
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
            description = "판정 기록 없음(ASSESSMENT_RECORD_NOT_FOUND) 또는 그 신청 구분에 직접 확인 조건이 없음"
                + "(SUBJECT_NOT_FOUND)",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = {
                    @ExampleObject(name = "판정 기록 없음", value = AssessmentExamples.ASSESSMENT_RECORD_NOT_FOUND),
                    @ExampleObject(name = "직접 확인 조건 없음", value = AssessmentExamples.DIRECT_CHECK_NOT_FOUND)
                }
            )
        )
    })
    ApiResponse<DirectCheckResponse> checkDirectCondition(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "A1·A2 tracks[].assessmentId",
            example = "1024:AT-M08-youth-general"
        )
        @PathVariable("assessmentId")
        @Pattern(regexp = AssessmentId.PATTERN)
        String assessmentId,
        @Parameter(
            description = "A3 직접 확인 줄의 conditionId",
            example = "R-M08-15"
        )
        @PathVariable("conditionId")
        @Pattern(regexp = CONDITION_ID_PATTERN)
        String conditionId
    );

    @DeleteMapping("/api/me/assessments/{assessmentId}/direct-checks/{conditionId}")
    @Operation(
        summary = "직접 확인 조건 「해당 없음」 체크 풀기(A32)",
        description = "A31로 저장한 체크를 지웁니다. 체크하지 않았어도 같은 응답을 줍니다. 판정 결과는 바뀌지 않습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "체크 풀림",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = AssessmentExamples.DIRECT_UNCHECKED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "assessmentId·conditionId 모양 오류",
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
            description = "판정 기록 없음(ASSESSMENT_RECORD_NOT_FOUND) 또는 그 신청 구분에 직접 확인 조건이 없음"
                + "(SUBJECT_NOT_FOUND)",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = {
                    @ExampleObject(name = "판정 기록 없음", value = AssessmentExamples.ASSESSMENT_RECORD_NOT_FOUND),
                    @ExampleObject(name = "직접 확인 조건 없음", value = AssessmentExamples.DIRECT_CHECK_NOT_FOUND)
                }
            )
        )
    })
    ApiResponse<DirectCheckResponse> uncheckDirectCondition(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "A1·A2 tracks[].assessmentId",
            example = "1024:AT-M08-youth-general"
        )
        @PathVariable("assessmentId")
        @Pattern(regexp = AssessmentId.PATTERN)
        String assessmentId,
        @Parameter(
            description = "A3 직접 확인 줄의 conditionId",
            example = "R-M08-15"
        )
        @PathVariable("conditionId")
        @Pattern(regexp = CONDITION_ID_PATTERN)
        String conditionId
    );
}
