package com.oinkoink.domain.housingapplication.wishlist.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.wishlist.application.SavedHouseService;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHouseResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHousesResponse;
import com.oinkoink.domain.housingapplication.wishlist.domain.CurrentHouses.House;
import com.oinkoink.domain.housingapplication.wishlist.presentation.api.SavedHouseApi;
import com.oinkoink.global.response.ApiResponse;

/**
 * 저장한 주택(F4~F6)의 실행. HTTP 계약과 문서는 {@link SavedHouseApi}에서 관리한다.
 */
@RestController
public class SavedHouseController implements SavedHouseApi {
    private final SavedHouseService service;

    public SavedHouseController(SavedHouseService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<SavedHouseResponse> saveHouse(Long memberId, String noticeId, String recruitUnitId,
        String houseType) {
        return ApiResponse.success(service.saveHouse(memberId, noticeId, new House(recruitUnitId, houseType)));
    }

    @Override
    public ApiResponse<Void> clearSavedHouse(Long memberId, String noticeId) {
        service.clearSavedHouse(memberId, noticeId);
        return ApiResponse.success(null);
    }

    @Override
    public ApiResponse<SavedHousesResponse> findSavedHouses(Long memberId) {
        return ApiResponse.success(service.findSavedHouses(memberId));
    }
}
