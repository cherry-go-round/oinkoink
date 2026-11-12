package com.oinkoink.domain.housingapplication.wishlist.presentation.api;

import org.jspecify.annotations.Nullable;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikeCountResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 공고별 주택 찜 목록(F1)·찜하기(F2)·찜 풀기(F3)의 HTTP 계약·문서(-534). 회원은 JWT의 회원 id다. Controller는 이 계약의 실행만
 * 구현한다.
 */
@Tag(name = "찜")
public interface HouseLikeApi {

    @GetMapping("/api/me/notices/{noticeId}/house-likes")
    @Operation(
        summary = "공고별 찜 목록(F1)",
        description = "지금 공고에 있는 찜한 주택(모집단위 × 주택형)을 찜한 순서로 카드 값과 함께 줍니다. trackId를 주면 그 신청 "
            + "구분 배정이 있는 찜만 주고 금액도 그 신청 구분 행에서 고릅니다. 재추출로 단지가 없어진 찜은 빠집니다. LH·SH·GH 공고는 "
            + "complex에 이은 기관 단지(A28)의 좌표·주변 시설 요약이 오고, 단지 사진은 LH 공고만 옵니다(매입·전세임대는 null). "
            + "어필 한 마디 문장은 FE가 만듭니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "찜 목록. 없으면 likes가 빈 배열",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HouseLikeExamples.LIKES)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HouseLikeExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HouseLikeExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<HouseLikesResponse> findLikes(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "공고 ID",
            example = "N-SH428"
        )
        @PathVariable("noticeId")
        String noticeId,
        @Parameter(
            description = "신청 구분 ID(A15·A17과 같음). 공고 상세에서 고른 신청 구분",
            example = "AT-SH428-1-youth-general"
        )
        @RequestParam(name = "trackId", required = false)
        @Nullable String trackId
    );

    @PutMapping("/api/me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}")
    @Operation(
        summary = "찜하기(F2)",
        description = "주택 하나를 찜합니다. 이미 찜했으면 그대로 두고 같은 응답을 줍니다. likeCount는 같은 trackId로 F1을 "
            + "부를 때의 개수입니다(찜 직후 팝업·월드컵 입구 문구용)."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "찜함",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HouseLikeExamples.COUNT)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HouseLikeExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고(NOTICE_NOT_FOUND), 지금 공고에 없는 모집단위·주택형이거나 trackId 배정이 없는 주택"
                + "(HOUSE_NOT_FOUND)",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HouseLikeExamples.HOUSE_NOT_FOUND)
            )
        )
    })
    ApiResponse<HouseLikeCountResponse> likeHouse(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "공고 ID",
            example = "N-SH428"
        )
        @PathVariable("noticeId")
        String noticeId,
        @Parameter(
            description = "모집단위 ID(A15 recruitUnitId)",
            example = "RU-c8036b71-B08-2-12"
        )
        @PathVariable("recruitUnitId")
        String recruitUnitId,
        @Parameter(
            description = "주택형 원문(A17 houseType)",
            example = "29"
        )
        @PathVariable("houseType")
        String houseType,
        @Parameter(
            description = "신청 구분 ID. 주면 그 신청 구분 배정이 있는 주택만 찜할 수 있다",
            example = "AT-SH428-1-youth-general"
        )
        @RequestParam(name = "trackId", required = false)
        @Nullable String trackId
    );

    @DeleteMapping("/api/me/notices/{noticeId}/house-likes/{recruitUnitId}/{houseType}")
    @Operation(
        summary = "찜 풀기(F3)",
        description = "주택 하나의 찜을 풉니다. 찜하지 않았거나 지금 공고에 없는 주택이어도 200입니다. 저장한 주택(저장됨)의 찜을 "
            + "풀면 저장도 함께 풀립니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "찜을 풀었거나 원래 없음",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = HouseLikeExamples.COUNT)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "401",
            description = "로그인 필요",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HouseLikeExamples.UNAUTHORIZED)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "404",
            description = "없는 공고",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HouseLikeExamples.NOTICE_NOT_FOUND)
            )
        )
    })
    ApiResponse<HouseLikeCountResponse> unlikeHouse(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "공고 ID",
            example = "N-SH428"
        )
        @PathVariable("noticeId")
        String noticeId,
        @Parameter(
            description = "모집단위 ID(A15 recruitUnitId)",
            example = "RU-c8036b71-B08-2-12"
        )
        @PathVariable("recruitUnitId")
        String recruitUnitId,
        @Parameter(
            description = "주택형 원문(A17 houseType)",
            example = "29"
        )
        @PathVariable("houseType")
        String houseType,
        @Parameter(
            description = "신청 구분 ID. 응답 likeCount를 셀 때만 쓴다",
            example = "AT-SH428-1-youth-general"
        )
        @RequestParam(name = "trackId", required = false)
        @Nullable String trackId
    );
}
