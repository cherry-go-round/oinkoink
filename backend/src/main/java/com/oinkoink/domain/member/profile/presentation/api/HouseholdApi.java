package com.oinkoink.domain.member.profile.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.member.profile.application.dto.response.ChildrenResponse;
import com.oinkoink.domain.member.profile.application.dto.response.HouseholdMembersResponse;
import com.oinkoink.domain.member.profile.presentation.dto.ChildAddRequest;
import com.oinkoink.domain.member.profile.presentation.dto.HouseholdMemberRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/**
 * 세대원 카드·자녀 추가의 HTTP 계약·문서(명세 A24~A27, -455). Controller는 이 계약의 실행만 구현한다. 모든 경로에
 * Access 토큰이 필요하다. 값이 바뀌면 회원 입력 버전이 오르고, 판정은 돌리지 않는다(다음 A1이 재판정을 알린다).
 */
@Tag(name = "세대원·자녀", description = "추가 질문의 세대원 카드 추가·수정·삭제와 자녀 추가")
public interface HouseholdApi {

    @PostMapping("/api/me/household-members")
    @Operation(summary = "세대원 추가(A24)",
        description = "따로 사는 가족을 더한다(출처 MANUAL). 관계는 PARENT·GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·"
            + "GRANDCHILD만 받는다. 칸은 {answerState, value}이고 상태는 ANSWERED·UNKNOWN, 칸을 비우면 아직 묻지 않은 "
            + "상태로 저장한다. 저장 뒤 카드 전체를 돌려준다. 받을 수 없는 값은 400 VALIDATION_FAILED입니다.")
    ApiResponse<HouseholdMembersResponse> createHouseholdMember(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Valid @RequestBody HouseholdMemberRequest request);

    @PutMapping("/api/me/household-members/{memberId}")
    @Operation(summary = "세대원 수정(A25)",
        description = "카드 한 장의 관계와 두 칸을 보낸 내용으로 바꾼다. 온보딩 카드(relationLocked)는 관계를 바꿀 수 없고 "
            + "같은 등본은 늘 예다. 없거나 본인 세대원이 아니면 404 MEMBER_NOT_FOUND, 받을 수 없는 값은 "
            + "400 VALIDATION_FAILED입니다.")
    ApiResponse<HouseholdMembersResponse> updateHouseholdMember(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "세대원 카드의 memberId") @PathVariable("memberId") String householdMemberId,
        @Valid @RequestBody HouseholdMemberRequest request);

    @DeleteMapping("/api/me/household-members/{memberId}")
    @Operation(summary = "세대원 삭제(A26)",
        description = "따로 사는 가족 카드(deletable)를 지운다. 그 사람에게 저장한 답도 함께 지운다. 남은 카드 번호는 다시 "
            + "매긴다. 없거나 본인 세대원이 아니면 404 MEMBER_NOT_FOUND, 온보딩 카드면 409 MEMBER_NOT_DELETABLE입니다.")
    ApiResponse<HouseholdMembersResponse> deleteHouseholdMember(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Parameter(description = "세대원 카드의 memberId") @PathVariable("memberId") String householdMemberId);

    @PostMapping("/api/me/children")
    @Operation(summary = "자녀 추가(A27)",
        description = "기존 자녀는 그대로 두고 한 명을 더한다. 오늘 이후 날짜면 태아다. 출생한 자녀인데 같은 세대 여부가 "
            + "없으면 400 VALIDATION_FAILED입니다. 「자녀가 있나요?」가 「예」가 아니면 「예」로 바꾼다. 저장 뒤 자녀 "
            + "전체를 돌려준다.")
    ApiResponse<ChildrenResponse> addChild(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Valid @RequestBody ChildAddRequest request);
}
