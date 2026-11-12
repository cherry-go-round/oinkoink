package com.oinkoink.domain.notice.detail.presentation.api;

import org.jspecify.annotations.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.notice.detail.application.dto.response.DepositConversionResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.JeonseEstimateResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeStatusResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse;
import com.oinkoink.domain.notice.schedule.application.dto.response.ScheduleResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;

/**
 * 공고 상세 공고 정보(A14~A17 -299, A5 -357, A28 -505)의 HTTP 계약·입력 검증·문서. 실행은 {@code NoticeDetailController}.
 * A14는 공개 조회이며 그 밖의 API는 로그인이 필요하다. 현재 공고 버전 기준이다.
 */
@Tag(
    name = "공고 상세",
    description = "현재 공고 버전의 요약·모집단위·일정·임대조건"
)
public interface NoticeDetailApi {

    @GetMapping("/api/notices/{noticeId}/jeonse-estimate")
    @Operation(summary = "전세임대 예상 금액(A19)",
        description = "공고의 지원 한도·본인 부담·금리와 산식으로 계산합니다. 입력은 저장하지 않습니다. "
            + "기준이 부족하거나 해석할 수 없으면 CRITERIA_MISSING을 반환합니다.")
    ApiResponse<JeonseEstimateResponse> getJeonseEstimate(
        @PathVariable("noticeId") @Pattern(regexp = ID_PATTERN) String noticeId,
        @RequestParam("trackId") @Pattern(regexp = ID_PATTERN) String trackId,
        @RequestParam("regionClass") @Pattern(regexp = "^[A-Z_]{1,64}$") String regionClass,
        @RequestParam("householdSize") @Positive int householdSize,
        @RequestParam("jeonseAmount") @Positive long jeonseAmount);

    /** 추출 계약의 공고·신청 구분·모집단위 id 모양 */
    String ID_PATTERN = "^[A-Za-z0-9_.-]{1,128}$";

    @GetMapping("/api/notices/{noticeId}")
    @Operation(
        summary = "공고 요약(A14)",
        description = "상세 상단·하단 버튼·취소 상태에 쓰는 값입니다. 접수 정보·제목·호수는 A11 카드와 같은 계산입니다. "
            + "판정이 실패·미지원이어도 그대로 내립니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "공고 요약",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeDetailExamples.SUMMARY)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeDetailExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<NoticeStatusResponse> getSummary(
        @Parameter(
            description = "공고 ID",
            example = "N-M08"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = ID_PATTERN)
        String noticeId,
        @Parameter(hidden = true) @AuthenticationPrincipal @Nullable Long memberId
    );

    @GetMapping("/api/notices/{noticeId}/recruit-units")
    @Operation(
        summary = "모집단위 목록(A15)",
        description = "주택 탭 단지·주택군·지역 카드입니다. trackId를 주면 그 신청 구분 배정이 있는 모집단위만 내립니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "모집단위 목록",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeDetailExamples.RECRUIT_UNITS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeDetailExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<RecruitUnitsResponse> getRecruitUnits(
        @Parameter(
            description = "공고 ID",
            example = "N-SH428"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = ID_PATTERN)
        String noticeId,
        @Parameter(
            description = "신청 구분(A1 tracks[].trackId). 없으면 전체",
            example = "AT-SH428-youth-general"
        )
        @RequestParam(name = "trackId", required = false)
        @Pattern(regexp = ID_PATTERN)
        @Nullable String trackId
    );

    @GetMapping("/api/notices/{noticeId}/complexes")
    @Operation(
        summary = "단지 위치·생활환경(A28)",
        description = "주택 탭 지도에 쓰는 기관 단지 목록입니다. 좌표와 반경 1km 생활시설은 배치가 미리 구해 둔 값입니다. "
            + "단지 목록을 주지 않는 공고(매입·전세임대, SH·GH)는 빈 목록입니다. A15 모집단위와 이름이 다를 수 있습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "단지 목록",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeDetailExamples.COMPLEXES)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeDetailExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<NoticeComplexesResponse> getComplexes(
        @Parameter(
            description = "공고 ID",
            example = "N-LH-2015122300020987"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = ID_PATTERN)
        String noticeId
    );

    @GetMapping("/api/notices/{noticeId}/schedule")
    @Operation(
        summary = "공고 일정(A16)",
        description = "공고에 적힌 이벤트를 기재 순서대로 내립니다. 원문에 없는 날짜를 만들지 않습니다. "
            + "trackId를 주면 공고 공통 일정과 그 신청 구분 일정만 내립니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "공고 일정",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeDetailExamples.SCHEDULE)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeDetailExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<ScheduleResponse> getSchedule(
        @Parameter(
            description = "공고 ID",
            example = "N-M08"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = ID_PATTERN)
        String noticeId,
        @Parameter(
            description = "신청 구분. 없으면 전체",
            example = "AT-M08-youth-general"
        )
        @RequestParam(name = "trackId", required = false)
        @Pattern(regexp = ID_PATTERN)
        @Nullable String trackId
    );

    @GetMapping("/api/notices/{noticeId}/rent-conditions")
    @Operation(
        summary = "임대조건 표(A17)",
        description = "주택 상세 임대조건 행입니다. 금액은 원 단위 정수이고 값 상태(valueStatus)로 미기재·개별 안내를 구별합니다. "
            + "condition.appliesToMe는 현재 공고 버전으로 만든 내 판정 기록에서 읽고, 없으면 null입니다. "
            + "물색형은 지원 한도·본인 부담·금리 표(lookupTables)를 함께 내립니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "임대조건 표",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeDetailExamples.RENT_CONDITIONS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeDetailExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<RentConditionsResponse> getRentConditions(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "공고 ID",
            example = "N-SH428"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = ID_PATTERN)
        String noticeId,
        @Parameter(
            description = "모집단위(A15 recruitUnitId). 없으면 공고의 모든 행",
            example = "RU-SH428-gangdong-11"
        )
        @RequestParam(name = "recruitUnitId", required = false)
        @Pattern(regexp = ID_PATTERN)
        @Nullable String recruitUnitId,
        @Parameter(
            description = "신청 구분. 없으면 전체",
            example = "AT-SH428-youth-general"
        )
        @RequestParam(name = "trackId", required = false)
        @Pattern(regexp = ID_PATTERN)
        @Nullable String trackId
    );

    @GetMapping("/api/notices/{noticeId}/selection-methods")
    @Operation(
        summary = "선정 방식(A5)",
        description = "공고에서 추출한 신청 구분별 선정 단계·순위별 원문·동점 처리 원문·예비입주자 기간입니다. "
            + "사용자와 무관한 공고 데이터이고 판정을 실행하지 않습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "선정 방식",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = NoticeDetailExamples.SELECTION_METHODS)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = NoticeDetailExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<SelectionMethodsResponse> getSelectionMethods(
        @Parameter(
            description = "공고 ID",
            example = "N-M08"
        )
        @PathVariable("noticeId")
        @Pattern(regexp = ID_PATTERN)
        String noticeId
    );

    @GetMapping("/api/notices/{noticeId}/rent-conditions/{rentConditionId}/conversion")
    @Operation(summary = "보증금 전환 예상 금액(A18)",
        description = "선택 가능한 보증금 단계를 한 번에 계산합니다. 입력·결과를 저장하지 않습니다. "
            + "conversionRuleId를 A8 CONVERSION_RULE subjectId로 사용합니다.")
    ApiResponse<DepositConversionResponse> getConversion(
        @PathVariable("noticeId") @Pattern(regexp = ID_PATTERN) String noticeId,
        @PathVariable("rentConditionId") @Pattern(regexp = ID_PATTERN) String rentConditionId);
}
