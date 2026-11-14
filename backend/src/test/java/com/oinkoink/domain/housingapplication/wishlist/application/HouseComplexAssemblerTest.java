package com.oinkoink.domain.housingapplication.wishlist.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.OffsetDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Complex;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.NearbySummary;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.HouseLikesResponse.Photo;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Coordinates;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Nearby;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NearbyCategory;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NearbyPlace;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NoticeComplex;

/** 기관 단지(A28) → 찜 카드 단지 칸(-608). 값은 개발 DB 과천지식정보타운 S12블록 행복주택. */
class HouseComplexAssemblerTest {

    @Test
    void nearbyKeepsOnlyTheNearestPlaceAndFallsBackToTheCommonRadius() {
        NoticeComplex gwacheon = new NoticeComplex(0, "과천지식정보타운 S12블록 행복주택", "경기도 과천시 과천대로12가길 33",
            new Coordinates(37.4171, 126.9875), null, null, new Nearby(1000, List.of(
                new NearbyCategory("SW8", "지하철역", null, 0, List.of()),
                new NearbyCategory("BUS", "버스 정류장", 500, 6, List.of(
                    new NearbyPlace("과천푸르지오오르투스", 210, 37.4152, 126.9875),
                    new NearbyPlace("정보과학도서관.원문동행정복지센터", 232, 37.4190, 126.9885))),
                new NearbyCategory("CS2", "편의점", null, 21, List.of(
                    new NearbyPlace("GS25 과천오르투스점", 50, 37.4168, 126.9879))))));
        Photo photo = new Photo("DOC-9376bc767a60d13c", "단지조감도", null, null);

        Complex complex = HouseComplexAssembler.toComplex(gwacheon, photo);

        assertThat(complex.name()).isEqualTo("과천지식정보타운 S12블록 행복주택");
        assertThat(complex.latitude()).isEqualTo(37.4171);
        assertThat(complex.longitude()).isEqualTo(126.9875);
        assertThat(complex.nearby()).containsExactly(
            new NearbySummary("SW8", "지하철역", 1000, 0, null, null),
            new NearbySummary("BUS", "버스 정류장", 500, 6, "과천푸르지오오르투스", 210),
            new NearbySummary("CS2", "편의점", 1000, 21, "GS25 과천오르투스점", 50));
        assertThat(complex.photo()).isEqualTo(photo);
    }

    @Test
    void unlocatedComplexHasNoCoordinatesNorNearby() {
        NoticeComplex unlocated = new NoticeComplex(0, "부산모라", "부산광역시 사상구 모라동 656-6", null, null, null, null);

        Complex complex = HouseComplexAssembler.toComplex(unlocated, null);

        assertThat(complex.latitude()).isNull();
        assertThat(complex.longitude()).isNull();
        assertThat(complex.nearby()).isEmpty();
        assertThat(complex.photo()).isNull();
        assertThat(complex.address()).isEqualTo("부산광역시 사상구 모라동 656-6");
    }

    @Test
    void signedPhotoIsPassedThrough() {
        Photo signed = new Photo("DOC-1", "전경사진", "https://example.com/signed",
            OffsetDateTime.parse("2026-11-10T10:05:00+09:00"));

        assertThat(HouseComplexAssembler.toComplex(
            new NoticeComplex(0, "여수미평1", null, null, null, null, null), signed).photo()).isEqualTo(signed);
    }
}
