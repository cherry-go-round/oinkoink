package com.oinkoink.domain.judgment.assessment.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentResponse;
import com.oinkoink.domain.judgment.noticeanswer.application.dto.response.MyTrackResponse;
import com.oinkoink.domain.judgment.noticeanswer.presentation.dto.MyTrackRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;

/**
 * 공고 상세 「내 분석」 판정 조회(A1)·실행(A2)(-355, 명세 A1·A2)과 내 신청 구분 지정(A6 -358, 명세 A6)의
 * HTTP 계약·입력 검증·문서.
 * 회원은 JWT의 회원 id다. Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "판정", description = "공고 판정 결과 조회·기록·재사용")
public interface NoticeAssessmentApi {

    // 추출 계약의 공고 id(예: N-M08) 모양
    String NOTICE_ID_PATTERN = "^[A-Za-z0-9_.-]{1,128}$";

    @GetMapping("/api/me/notices/{noticeId}/assessment")
    @Operation(summary = "공고의 내 판정 조회(A1)",
        description = "판정을 새로 실행하지 않고 지금 기준으로 재사용할 수 있는 판정 기록을 돌려줍니다. "
            + "없으면 404 ASSESSMENT_NOT_FOUND이고, 화면은 A2(POST)로 판정합니다. "
            + "프로필이 없으면 NOT_EVALUATED, 판정을 열지 않은 상품이면 NOT_SUPPORTED로 바로 답합니다.")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
            description = "판정 결과. 업무 상태는 data.assessmentState로 구분합니다.", useReturnTypeSchema = true,
            content = @Content(mediaType = "application/json", examples = {
                @ExampleObject(name = "판정 완료", value = NoticeAssessmentExamples.JUDGED),
                @ExampleObject(name = "프로필 없음", value = NoticeAssessmentExamples.NOT_EVALUATED)
            })),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "로그인 필요",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeAssessmentExamples.UNAUTHORIZED))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404",
            description = "없는 공고(NOTICE_NOT_FOUND) 또는 지금 기준 판정 기록 없음(ASSESSMENT_NOT_FOUND)",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = {
                    @ExampleObject(name = "판정 기록 없음", value = NoticeAssessmentExamples.ASSESSMENT_NOT_FOUND),
                    @ExampleObject(name = "공고 없음", value = NoticeAssessmentExamples.NOTICE_NOT_FOUND)
                }))
    })
    ApiResponse<AssessmentResponse> getAssessment(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "공고 ID", example = "N-M08")
        @PathVariable("noticeId") @Pattern(regexp = NOTICE_ID_PATTERN) String noticeId);

    @PostMapping("/api/me/notices/{noticeId}/assessment")
    @Operation(summary = "공고의 내 판정 실행(A2)",
        description = "재사용할 판정 기록이 있으면 그것을, 없으면 판정을 동기로 실행해 성공한 결과를 저장합니다. "
            + "Body는 없습니다. 판정 실패는 HTTP 200의 FAILED(failureReason)이고, "
            + "공고 분석·정정 반영 중이면 UPDATING(retryAfterSeconds)입니다. "
            + "UPDATING이거나 공고 분석 실패(FAILED·ANALYSIS_FAILED)일 때 지금 내 정보로 판정한 이전 기록이 있으면 "
            + "freshness=PREVIOUS로 함께 줍니다. 판정 요청 실패(REQUEST_FAILED)에는 이전 기록을 주지 않습니다.")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
            description = "판정 결과. 업무 상태는 data.assessmentState로 구분합니다.", useReturnTypeSchema = true,
            content = @Content(mediaType = "application/json", examples = {
                @ExampleObject(name = "판정 완료", value = NoticeAssessmentExamples.JUDGED),
                @ExampleObject(name = "분석 중", value = NoticeAssessmentExamples.UPDATING),
                @ExampleObject(name = "분석 실패", value = NoticeAssessmentExamples.ANALYSIS_FAILED)
            })),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "로그인 필요",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeAssessmentExamples.UNAUTHORIZED))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404", description = "없는 공고",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeAssessmentExamples.NOTICE_NOT_FOUND)))
    })
    ApiResponse<AssessmentResponse> createAssessment(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "공고 ID", example = "N-M08")
        @PathVariable("noticeId") @Pattern(regexp = NOTICE_ID_PATTERN) String noticeId);

    @PutMapping("/api/me/notices/{noticeId}/my-track")
    @Operation(
        summary = "내 신청 구분 지정(A6)",
        description = "공고의 지금 버전에 있는 신청 구분을 내 신청 구분으로 저장합니다. 다시 지정하면 덮어씁니다. "
            + "판정 결과는 보지 않으므로 NO_MATCH 신청 구분도 저장합니다. 지정을 바꾸면 다음 A1은 "
            + "ASSESSMENT_NOT_FOUND이고, 화면은 A2로 다시 판정합니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "저장한 신청 구분",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeAssessmentExamples.MY_TRACK)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "400",
            description = "trackId 없음·모양 오류",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure")
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요(회원 행이 없을 때 포함)",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeAssessmentExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고 또는 공고의 어느 버전에도 없는 신청 구분(둘 다 NOTICE_NOT_FOUND)",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = {
                    @ExampleObject(name = "공고 없음", value = NoticeAssessmentExamples.NOTICE_NOT_FOUND),
                    @ExampleObject(name = "신청 구분 없음", value = NoticeAssessmentExamples.TRACK_NOT_FOUND)
                }
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "409",
            description = "정정으로 없어진 신청 구분",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeAssessmentExamples.TRACK_NOT_AVAILABLE)
            )
        )
    })
    ApiResponse<MyTrackResponse> updateMyTrack(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "공고 ID",
            example = "N-M08"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = NOTICE_ID_PATTERN)
        String noticeId,
        @Valid
        @RequestBody
        MyTrackRequest request
    );
}
