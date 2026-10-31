package com.oinkoink.domain.judgment.presentation;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.judgment.application.NoticeJudgmentService;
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
 * 공고 판정 결과 조회 API(-176). 02 상단 경로 칩·내 자격 카드가 부른다.
 *
 * <p>판정 상태와 상관없이 200으로 응답하고, 화면은 {@code judgmentStatus}로 분기한다.
 * DB에 없는 공고 버전 id만 404다({@link com.oinkoink.domain.judgment.application.NoticeVersionNotFoundException}, -236).
 * 사용자는 인증이 생기기 전까지 임시로 {@code X-User-Id} 헤더로 받는다.
 */
@RestController
@Tag(name = "판정", description = "공고 판정 결과 조회·기록·재사용")
public class NoticeJudgmentController {

    // 공고 버전 id(예: NV-M08-1)와 사용자 id 모양. 사용자 id는 개발용 프로필 파일 이름이 되므로 경로 문자를 막는다
    private static final String ID_PATTERN = "^[A-Za-z0-9_-]{1,64}$";

    private final NoticeJudgmentService noticeJudgmentService;

    public NoticeJudgmentController(NoticeJudgmentService noticeJudgmentService) {
        this.noticeJudgmentService = noticeJudgmentService;
    }

    @GetMapping("/api/notices/{noticeVersionId}/judgment")
    @Operation(summary = "공고 버전의 내 판정 결과 조회",
        description = "재사용 가능한 판정 기록이 없으면 새로 판정하고 성공한 결과를 저장합니다. "
            + "프로필·회원이 없으면 NOT_EVALUATED입니다. 엔진 실패는 HTTP 200의 FAILED로 반환하며, "
            + "FAILED·UPDATING일 때 이전 기록이 있으면 previousResult=true로 함께 제공합니다.")
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
            description = "판정 결과. 업무 상태는 data.judgmentStatus로 구분합니다.", useReturnTypeSchema = true,
            content = @Content(mediaType = "application/json", examples = {
                @ExampleObject(name = "미입력", value = """
                    {"success":true,"data":{"noticeVersionId":"NV-M08-1",
                    "judgmentStatus":"NOT_EVALUATED","failureReason":null,"notice":null,
                    "unitCountLabel":null,"tracks":null,"fieldsToAsk":null,"previousResult":false,
                    "previousBasisLabel":null,"judgedAt":null,"usesApplyDate":null}}
                    """),
                @ExampleObject(name = "판정 요청 시간 초과", value = """
                    {"success":true,"data":{"noticeVersionId":"NV-M08-1",
                    "judgmentStatus":"FAILED","failureReason":"TIMEOUT","notice":null,
                    "unitCountLabel":null,"tracks":null,"fieldsToAsk":null,"previousResult":false,
                    "previousBasisLabel":null,"judgedAt":null,"usesApplyDate":null}}
                    """)
            })),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "400",
            description = "필수 사용자 헤더 누락 또는 ID 형식 오류",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = """
                    {"success":false,"error":{"code":"MISSING_REQUIRED_HEADER",
                    "message":"필수 요청 헤더가 없습니다."}}
                    """))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "404",
            description = "회원·프로필이 있는 요청에서 대상 공고 버전을 찾지 못함",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = """
                    {"success":false,"error":{"code":"NOTICE_VERSION_NOT_FOUND",
                    "message":"공고 버전이 없습니다."}}
                    """))),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "500",
            description = "예상하지 못한 서버 오류",
            content = @Content(mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = """
                    {"success":false,"error":{"code":"INTERNAL_SERVER_ERROR",
                    "message":"서버 오류가 발생했습니다."}}
                    """)))
    })
    public ApiResponse<NoticeJudgmentResponse> getNoticeJudgment(
        @Parameter(description = "인증 도입 전 임시 사용자 ID. 개발용 프로필 예: minsu", example = "minsu")
        @RequestHeader("X-User-Id") @Pattern(regexp = ID_PATTERN) String userId,
        @Parameter(description = "공고 ID가 아닌 공고 버전 ID", example = "NV-M08-1")
        @PathVariable @Pattern(regexp = ID_PATTERN) String noticeVersionId) {
        return ApiResponse.success(noticeJudgmentService.getNoticeJudgment(userId, noticeVersionId));
    }

}
