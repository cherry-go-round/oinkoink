package com.oinkoink.domain.housingapplication.wishlist.presentation;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.wishlist.application.HouseLikeService;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikeCountResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse;
import com.oinkoink.domain.housingapplication.wishlist.domain.CurrentHouses.House;
import com.oinkoink.domain.housingapplication.wishlist.presentation.api.HouseLikeApi;
import com.oinkoink.global.response.ApiResponse;

/**
 * 공고별 주택 찜(F1~F3)의 실행. HTTP 계약과 문서는 {@link HouseLikeApi}에서 관리한다.
 */
@RestController
public class HouseLikeController implements HouseLikeApi {
    private final HouseLikeService service;

    public HouseLikeController(HouseLikeService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<HouseLikesResponse> findLikes(Long memberId, String noticeId, @Nullable String trackId) {
        return ApiResponse.success(service.findLikes(memberId, noticeId, trackId));
    }

    @Override
    public ApiResponse<HouseLikeCountResponse> likeHouse(Long memberId, String noticeId, String recruitUnitId,
        String houseType, @Nullable String trackId) {
        return ApiResponse.success(service.likeHouse(memberId, noticeId, new House(recruitUnitId, houseType), trackId));
    }

    @Override
    public ApiResponse<HouseLikeCountResponse> unlikeHouse(Long memberId, String noticeId, String recruitUnitId,
        String houseType, @Nullable String trackId) {
        return ApiResponse.success(
            service.unlikeHouse(memberId, noticeId, new House(recruitUnitId, houseType), trackId));
    }
}
