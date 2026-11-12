package com.oinkoink.domain.housingapplication.wishlist.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;

import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHouseResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHousesResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 저장한 주택(화면 「저장됨」) 저장하기(F4)·저장 취소(F5)·목록(F6)의 HTTP 계약·문서(-535). 회원은 JWT의 회원 id다. Controller는
 * 이 계약의 실행만 구현한다.
 */
@Tag(name = "찜")
public interface SavedHouseApi {

    @PutMapping("/api/me/notices/{noticeId}/saved-house/{recruitUnitId}/{houseType}")
    @Operation(
        summary = "저장하기(F4)",
        description = "찜한 주택 하나를 공고의 저장한 주택(저장됨)으로 합니다. 공고마다 하나라 다른 주택이 저장돼 있으면 이 주택으로 "
            + "옮깁니다. 같은 주택을 다시 저장해도 그대로입니다. 신청 구분은 가리지 않습니다. 저장한 뒤 신청 기록을 만들면(B10) 이 "
            + "주택이 기록에 옮겨 적혀 B2·B3 house로 보입니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "저장함",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = SavedHouseExamples.SAVED)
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
            description = "없는 공고(NOTICE_NOT_FOUND), 지금 공고에 없는 모집단위·주택형(HOUSE_NOT_FOUND)",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = HouseLikeExamples.HOUSE_NOT_FOUND)
            )
        ),
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "409",
            description = "찜하지 않은 주택(HOUSE_NOT_LIKED). 먼저 찜하기(F2)를 부른다",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(ref = "#/components/schemas/ApiFailure"),
                examples = @ExampleObject(value = SavedHouseExamples.HOUSE_NOT_LIKED)
            )
        )
    })
    ApiResponse<SavedHouseResponse> saveHouse(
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
            description = "모집단위 ID(A15·F1 recruitUnitId)",
            example = "RU-c8036b71-B08-2-12"
        )
        @PathVariable("recruitUnitId")
        String recruitUnitId,
        @Parameter(
            description = "주택형 원문(A17·F1 houseType)",
            example = "29"
        )
        @PathVariable("houseType")
        String houseType
    );

    @DeleteMapping("/api/me/notices/{noticeId}/saved-house")
    @Operation(
        summary = "저장 취소(F5)",
        description = "공고의 저장한 주택을 비웁니다. 찜은 남습니다. 저장한 주택이 없어도 200입니다. 이미 만든 신청 기록의 "
            + "house는 바뀌지 않습니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "저장을 비웠거나 원래 없음",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = SavedHouseExamples.CLEARED)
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
    ApiResponse<Void> clearSavedHouse(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Parameter(
            description = "공고 ID",
            example = "N-SH428"
        )
        @PathVariable("noticeId")
        String noticeId
    );

    @GetMapping("/api/me/saved-houses")
    @Operation(
        summary = "저장한 주택 목록(F6)",
        description = "신청 기록이 아직 없는 공고의 저장한 주택을 저장한 순서로 줍니다(공고마다 하나). 신청 관리 「진행 중」 탭 맨 "
            + "위 「저장됨」 카드용입니다. 같은 공고에 신청 기록이 생기면(종료 포함) 빠지고 그 공고는 B2 카드 house로 보입니다. "
            + "재추출로 단지가 없어진 주택도 빠집니다. nextSchedule은 접수 일정이고 접수가 끝났으면 null입니다."
    )
    @ApiResponses({
        @io.swagger.v3.oas.annotations.responses.ApiResponse(
            responseCode = "200",
            description = "저장한 주택 목록. 없으면 items가 빈 배열",
            useReturnTypeSchema = true,
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(value = SavedHouseExamples.SAVED_HOUSES)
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
        )
    })
    ApiResponse<SavedHousesResponse> findSavedHouses(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId
    );
}
