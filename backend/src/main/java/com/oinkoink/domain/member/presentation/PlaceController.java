package com.oinkoink.domain.member.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.member.application.MemberPlaceService;
import com.oinkoink.domain.member.application.PlaceSearchService;
import com.oinkoink.domain.member.application.dto.response.MemberPlaceResponse;
import com.oinkoink.domain.member.application.dto.response.MemberPlacesResponse;
import com.oinkoink.domain.member.application.dto.response.PlaceSearchResponse;
import com.oinkoink.domain.member.presentation.api.PlaceApi;
import com.oinkoink.domain.member.presentation.dto.PlaceRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 내 장소 API의 실행. HTTP 계약과 문서는 {@link PlaceApi}에서 관리한다.
 */
@RestController
public class PlaceController implements PlaceApi {

    private final MemberPlaceService memberPlaceService;
    private final PlaceSearchService placeSearchService;

    public PlaceController(MemberPlaceService memberPlaceService, PlaceSearchService placeSearchService) {
        this.memberPlaceService = memberPlaceService;
        this.placeSearchService = placeSearchService;
    }

    @Override
    public ApiResponse<MemberPlacesResponse> findPlaces(Long memberId) {
        return ApiResponse.success(memberPlaceService.findPlaces(memberId));
    }

    @Override
    public ApiResponse<MemberPlaceResponse> createPlace(Long memberId, PlaceRequest request) {
        return ApiResponse.success(memberPlaceService.createPlace(memberId, request.toServiceRequest()));
    }

    @Override
    public ApiResponse<MemberPlaceResponse> updatePlace(Long memberId, String placeId, PlaceRequest request) {
        return ApiResponse.success(memberPlaceService.updatePlace(memberId, placeId, request.toServiceRequest()));
    }

    @Override
    public ApiResponse<Void> deletePlace(Long memberId, String placeId) {
        memberPlaceService.deletePlace(memberId, placeId);
        return ApiResponse.success(null);
    }

    @Override
    public ApiResponse<PlaceSearchResponse> searchPlaces(Long memberId, String query) {
        return ApiResponse.success(placeSearchService.searchPlaces(query));
    }
}
