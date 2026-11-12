package com.oinkoink.domain.member.savedplace.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.member.savedplace.application.PlaceSearchService;
import com.oinkoink.domain.member.savedplace.application.SavedPlaceService;
import com.oinkoink.domain.member.savedplace.application.dto.response.PlaceSearchResponse;
import com.oinkoink.domain.member.savedplace.application.dto.response.SavedPlaceResponse;
import com.oinkoink.domain.member.savedplace.application.dto.response.SavedPlacesResponse;
import com.oinkoink.domain.member.savedplace.presentation.api.PlaceApi;
import com.oinkoink.domain.member.savedplace.presentation.dto.PlaceRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 내 장소 API의 실행. HTTP 계약과 문서는 {@link PlaceApi}에서 관리한다.
 */
@RestController
public class PlaceController implements PlaceApi {

    private final SavedPlaceService savedPlaceService;
    private final PlaceSearchService placeSearchService;

    public PlaceController(SavedPlaceService savedPlaceService, PlaceSearchService placeSearchService) {
        this.savedPlaceService = savedPlaceService;
        this.placeSearchService = placeSearchService;
    }

    @Override
    public ApiResponse<SavedPlacesResponse> findPlaces(Long memberId) {
        return ApiResponse.success(savedPlaceService.findPlaces(memberId));
    }

    @Override
    public ApiResponse<SavedPlaceResponse> createPlace(Long memberId, PlaceRequest request) {
        return ApiResponse.success(savedPlaceService.createPlace(memberId, request.toServiceRequest()));
    }

    @Override
    public ApiResponse<SavedPlaceResponse> updatePlace(Long memberId, String placeId, PlaceRequest request) {
        return ApiResponse.success(savedPlaceService.updatePlace(memberId, placeId, request.toServiceRequest()));
    }

    @Override
    public ApiResponse<Void> deletePlace(Long memberId, String placeId) {
        savedPlaceService.deletePlace(memberId, placeId);
        return ApiResponse.success(null);
    }

    @Override
    public ApiResponse<PlaceSearchResponse> searchPlaces(Long memberId, String query) {
        return ApiResponse.success(placeSearchService.searchPlaces(query));
    }
}
