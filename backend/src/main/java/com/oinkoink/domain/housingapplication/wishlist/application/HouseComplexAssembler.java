package com.oinkoink.domain.housingapplication.wishlist.application;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Complex;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.NearbySummary;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Photo;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Coordinates;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Nearby;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NearbyCategory;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NearbyPlace;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NoticeComplex;

/**
 * 기관 단지(A28)를 찜 카드의 단지 칸(F1 {@code complex}, -608)으로 바꾼다. 주변 시설은 종류마다 가장 가까운 1곳만 남긴다.
 */
final class HouseComplexAssembler {

    private HouseComplexAssembler() {
    }

    /**
     * @param photo 이 단지의 사진. 없으면 null
     */
    static Complex toComplex(NoticeComplex complex, @Nullable Photo photo) {
        Coordinates coordinates = complex.coordinates();
        return new Complex(
            complex.name(),
            complex.address(),
            coordinates == null ? null : coordinates.latitude(),
            coordinates == null ? null : coordinates.longitude(),
            toNearby(complex.nearby()),
            photo);
    }

    private static List<NearbySummary> toNearby(@Nullable Nearby nearby) {
        if (nearby == null) {
            return List.of();
        }
        return nearby.categories().stream()
            .map(category -> toSummary(category, nearby.radiusM()))
            .toList();
    }

    /** A28 {@code places}는 가까운 순이다 */
    private static NearbySummary toSummary(NearbyCategory category, int defaultRadiusM) {
        NearbyPlace nearest = category.places().isEmpty() ? null : category.places().getFirst();
        Integer radiusM = category.radiusM();
        return new NearbySummary(
            category.code(),
            category.label(),
            radiusM == null ? defaultRadiusM : radiusM,
            category.count(),
            nearest == null ? null : nearest.name(),
            nearest == null ? null : nearest.distanceM());
    }
}
