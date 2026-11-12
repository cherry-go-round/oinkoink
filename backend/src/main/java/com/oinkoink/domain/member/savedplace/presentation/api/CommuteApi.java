package com.oinkoink.domain.member.savedplace.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.member.savedplace.application.dto.response.CommuteResponse;
import com.oinkoink.domain.member.savedplace.presentation.dto.CommuteRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/**
 * 출퇴근 경로의 HTTP 계약·문서(명세 A29, -508). Access 토큰이 필요하다.
 */
@Tag(name = "출퇴근 경로", description = "단지·매물에서 내 장소까지 대중교통 경로(TMAP)")
public interface CommuteApi {

    @PostMapping("/api/me/commutes")
    @Operation(summary = "출퇴근 경로(A29)",
        description = "출발점(1~10개)마다 저장한 장소까지 가장 빠른 대중교통 경로를 준다. 오늘 뒤 가장 가까운 평일의 출발 "
            + "시각(기본 08:00)으로 찾는다. 칸마다 status가 OK·NO_ROUTE·UNAVAILABLE이고 칸 실패는 200으로 내린다. "
            + "장소가 없거나 본인 장소가 아니면 404 PLACE_NOT_FOUND, 회원별 분당 20회를 넘으면 429 COMMUTE_RATE_LIMITED, "
            + "받을 수 없는 값은 400 VALIDATION_FAILED입니다.")
    ApiResponse<CommuteResponse> findCommutes(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Valid @RequestBody CommuteRequest request);
}
