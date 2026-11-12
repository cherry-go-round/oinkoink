package com.oinkoink.domain.member.savedplace.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.member.savedplace.application.dto.response.PlaceSearchResponse;
import com.oinkoink.domain.member.savedplace.application.dto.response.SavedPlaceResponse;
import com.oinkoink.domain.member.savedplace.application.dto.response.SavedPlacesResponse;
import com.oinkoink.domain.member.savedplace.presentation.dto.PlaceRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 내 장소의 HTTP 계약·문서(명세 U6~U9, -508). 출퇴근 경로(A29)의 도착 장소다. 모든 경로에 Access 토큰이 필요하다.
 * 장소는 개인정보 수집·이용 동의의 선택 항목이고, FE는 처음 저장할 때 고지를 보인다.
 */
@Tag(name = "내 장소", description = "출퇴근 경로의 도착 장소(직장·학교 등) 목록·추가·수정·삭제")
public interface PlaceApi {

    @GetMapping("/api/me/places")
    @Operation(summary = "내 장소 목록(U6)", description = "저장한 순서다. 장소가 없으면 빈 목록이다.")
    ApiResponse<SavedPlacesResponse> findPlaces(@Parameter(hidden = true) @AuthenticationPrincipal Long memberId);

    @PostMapping("/api/me/places")
    @Operation(summary = "내 장소 추가(U7)",
        description = "장소를 하나 더한다(회원당 5개). 좌표는 장소 검색으로 얻은 국내 WGS84 좌표다. 같은 칩 이름이 있으면 "
            + "409 PLACE_LABEL_DUPLICATED, 5개를 넘으면 409 PLACE_LIMIT_EXCEEDED, 받을 수 없는 값은 400 "
            + "VALIDATION_FAILED입니다.")
    ApiResponse<SavedPlaceResponse> createPlace(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Valid @RequestBody PlaceRequest request);

    @PutMapping("/api/me/places/{placeId}")
    @Operation(summary = "내 장소 수정(U8)",
        description = "장소 하나를 보낸 내용으로 통째 바꾼다. 없거나 본인 장소가 아니면 404 PLACE_NOT_FOUND, 칩 이름이 다른 "
            + "장소와 겹치면 409 PLACE_LABEL_DUPLICATED입니다.")
    ApiResponse<SavedPlaceResponse> updatePlace(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "장소 ID(U6 placeId)") @PathVariable("placeId") String placeId,
        @Valid @RequestBody PlaceRequest request);

    @DeleteMapping("/api/me/places/{placeId}")
    @Operation(summary = "내 장소 삭제(U9)", description = "없거나 본인 장소가 아니면 404 PLACE_NOT_FOUND입니다.")
    ApiResponse<Void> deletePlace(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "장소 ID(U6 placeId)") @PathVariable("placeId") String placeId);

    @GetMapping("/api/me/places/search")
    @Operation(summary = "장소 검색(U10)",
        description = "검색어(1~50자)로 장소를 찾는다(카카오 로컬, -627). 최대 10개이고 국내 좌표만 준다. 고른 결과로 U7을 "
            + "부른다. 검색어와 결과는 저장하지 않는다. 검색할 수 없으면 503 PLACE_SEARCH_UNAVAILABLE입니다.")
    ApiResponse<PlaceSearchResponse> searchPlaces(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "검색어 1~50자(회사·학교·역 이름 등)") @RequestParam("query") @NotBlank @Size(max = 50)
        String query);
}
