package com.oinkoink.domain.member.profile.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.member.profile.application.HouseholdMemberService;
import com.oinkoink.domain.member.profile.application.dto.response.ChildrenResponse;
import com.oinkoink.domain.member.profile.application.dto.response.HouseholdMembersResponse;
import com.oinkoink.domain.member.profile.presentation.api.HouseholdApi;
import com.oinkoink.domain.member.profile.presentation.dto.ChildAddRequest;
import com.oinkoink.domain.member.profile.presentation.dto.HouseholdMemberRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 세대원 카드·자녀 추가 API의 실행. HTTP 계약과 문서는 {@link HouseholdApi}에서 관리한다.
 */
@RestController
public class HouseholdController implements HouseholdApi {

    private final HouseholdMemberService householdMemberService;

    public HouseholdController(HouseholdMemberService householdMemberService) {
        this.householdMemberService = householdMemberService;
    }

    @Override
    public ApiResponse<HouseholdMembersResponse> createHouseholdMember(Long memberId, HouseholdMemberRequest request) {
        return ApiResponse.success(
            householdMemberService.createHouseholdMember(memberId, request.toServiceRequest()));
    }

    @Override
    public ApiResponse<HouseholdMembersResponse> updateHouseholdMember(Long memberId, String householdMemberId,
        HouseholdMemberRequest request) {
        return ApiResponse.success(
            householdMemberService.updateHouseholdMember(memberId, householdMemberId, request.toServiceRequest()));
    }

    @Override
    public ApiResponse<HouseholdMembersResponse> deleteHouseholdMember(Long memberId, String householdMemberId) {
        return ApiResponse.success(householdMemberService.deleteHouseholdMember(memberId, householdMemberId));
    }

    @Override
    public ApiResponse<ChildrenResponse> addChild(Long memberId, ChildAddRequest request) {
        return ApiResponse.success(
            householdMemberService.addChild(memberId, request.birthDate(), request.isResidentTogether()));
    }
}
