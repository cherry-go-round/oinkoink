package com.oinkoink.domain.judgment.additionalquestion.presentation.api;

import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AdditionalQuestionsResponse;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AnswerSaveResponse;
import com.oinkoink.domain.judgment.additionalquestion.presentation.dto.AnswerSaveRequest;
import com.oinkoink.domain.judgment.assessment.presentation.api.NoticeAssessmentApi;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;

/**
 * 추가 질문 목록(A22)과 답 저장(A23)(-309, 명세 「추가 질문」)의 HTTP 계약·입력 검증·문서.
 * 회원은 JWT의 회원 id다. Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "판정", description = "공고 판정 결과 조회·기록·재사용")
public interface AdditionalQuestionApi {

    /** 질문 ID 모양: 코드(Q06-1·Q06-1p) 또는 코드:대상(Q22-1:parents-together·Q22-1:31) */
    String QUESTION_ID_PATTERN = "^Q[0-9]{2}-[0-9]{1,2}p?(:[A-Za-z0-9-]{1,64})?$";

    @GetMapping("/api/me/notices/{noticeId}/additional-questions")
    @Operation(summary = "추가 질문 목록(A22)",
        description = "지금 기준 판정 기록의 물을 칸을 카탈로그 질문으로 바꿔 줍니다. 판정을 새로 실행하지 않습니다. "
            + "기록이 없으면 404 ASSESSMENT_NOT_FOUND이고 화면은 A2 뒤 다시 부릅니다. "
            + "questionIds를 주면 그 질문만(모름으로 답한 질문 포함) 줍니다.")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "질문 목록",
            useReturnTypeSchema = true),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "로그인 필요",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404",
            description = "없는 공고(NOTICE_NOT_FOUND) 또는 지금 기준 판정 기록 없음(ASSESSMENT_NOT_FOUND)",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    })
    ApiResponse<AdditionalQuestionsResponse> getAdditionalQuestions(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "공고 ID", example = "N-M08")
        @PathVariable("noticeId") @Pattern(regexp = NoticeAssessmentApi.NOTICE_ID_PATTERN) String noticeId,
        @Parameter(description = "이 질문만 받기(반복 전달)", example = "Q22-1:parents-together")
        @RequestParam(name = "questionIds", required = false) @Nullable List<String> questionIds);

    @PutMapping("/api/me/notices/{noticeId}/additional-questions/{questionId}/answer")
    @Operation(summary = "추가 질문 답 저장(A23)",
        description = "질문 하나의 답을 저장합니다. 저장 위치(프로필·이 공고만)는 서버가 질문으로 정합니다. "
            + "같은 답을 다시 보내도 결과가 같습니다. 저장한 뒤 다시 판정해 남은 질문 ID(remainingQuestionIds)를 "
            + "주고, 판정하지 못하면 null입니다. 방금 답으로 열린 뒤 질문은 followUpQuestion입니다.")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "저장 결과",
            useReturnTypeSchema = true),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400",
            description = "값·칸·대상 오류(VALIDATION_FAILED), 받지 않는 상태(ANSWER_STATE_NOT_ALLOWED)",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "401", description = "로그인 필요",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404",
            description = "없는 공고(NOTICE_NOT_FOUND), 없는 질문·대상(QUESTION_NOT_FOUND)",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "409",
            description = "이 공고에서 더 묻지 않는 질문(QUESTION_NOT_AVAILABLE), 선행 답 없음(GATE_NOT_ANSWERED)",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure")))
    })
    ApiResponse<AnswerSaveResponse> saveAnswer(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "공고 ID", example = "N-M08")
        @PathVariable("noticeId") @Pattern(regexp = NoticeAssessmentApi.NOTICE_ID_PATTERN) String noticeId,
        @Parameter(description = "A22 questionId", example = "Q22-1:parents-together")
        @PathVariable("questionId") @Pattern(regexp = QUESTION_ID_PATTERN) String questionId,
        @RequestBody @Valid AnswerSaveRequest request);
}
