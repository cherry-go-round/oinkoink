package com.oinkoink.domain.notice.detail.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.ComplexImage;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Coordinates;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Nearby;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NearbyCategory;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NearbyPlace;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NoticeComplex;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse.Complex;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.document.application.FileUrlSigner;
import com.oinkoink.domain.notice.document.application.FileUrlSigner.SignedUrl;

/**
 * A28(-505): 현재 공고 버전의 단지를 순서대로 옮기고, 좌표·주변 시설이 없는 단지도 그대로 내린다. 단지가 하나면
 * 단지 사진 한 장을 서명해 싣는다(-737).
 */
class NoticeComplexServiceTest {

    private static final long VERSION_ID = 31L;

    private final NoticeQueryRepository noticeQuery = mock(NoticeQueryRepository.class);
    private final NoticeComplexQueryRepository complexQuery = mock(NoticeComplexQueryRepository.class);
    private final FileUrlSigner signer = mock(FileUrlSigner.class);
    private final NoticeComplexService service = new NoticeComplexService(noticeQuery, complexQuery, signer);

    @Test
    void mapsCoordinatesAndNearbyOfCurrentVersion() {
        when(noticeQuery.findCurrentVersion("N-LH-1")).thenReturn(Optional.of(version()));
        NearbyPlace station = new NearbyPlace("논현역", 246, 37.40, 126.72);
        Nearby nearby = new Nearby(1000, List.of(new NearbyCategory("SW8", "지하철역", null, 1, List.of(station))));
        when(complexQuery.findComplexes(VERSION_ID)).thenReturn(List.of(
            new NoticeComplex(0, "인천논현3단지", "인천광역시 남동구 논현로 45", new Coordinates(37.4, 126.72), 1094,
                "2006.04", nearby),
            new NoticeComplex(1, "찾지 못한 단지", "부산광역시 사상구 모라동 656-6", null, null, null, null)));

        NoticeComplexesResponse response = service.getComplexes("N-LH-1");

        assertThat(response.noticeId()).isEqualTo("N-LH-1");
        Complex located = response.complexes().getFirst();
        assertThat(located.latitude()).isEqualTo(37.4);
        assertThat(located.nearby()).isNotNull();
        assertThat(located.nearby().categories().getFirst().places().getFirst().distanceM()).isEqualTo(246);
        Complex missing = response.complexes().get(1);
        assertThat(missing.latitude()).isNull();
        assertThat(missing.longitude()).isNull();
        assertThat(missing.nearby()).isNull();
        assertThat(missing.address()).isEqualTo("부산광역시 사상구 모라동 656-6");
        assertThat(response.complexes()).extracting(Complex::complexIndex).containsExactly(0, 1);
        // 단지명이 붙은 이미지가 없으면 단지가 둘일 때 사진을 고르지 않는다
        assertThat(response.complexes()).allSatisfy(complex -> assertThat(complex.photo()).isNull());
    }

    @Test
    void severalComplexesGetPhotosFromImagesOfTheSameName() {
        when(noticeQuery.findCurrentVersion("N-LH-6")).thenReturn(Optional.of(version()));
        when(complexQuery.findComplexes(VERSION_ID)).thenReturn(List.of(
            new NoticeComplex(0, "화성동탄2 A4-1블록 행복주택", null, null, null, null, null),
            new NoticeComplex(1, "화성동탄2 A-53블록 행복주택", null, null, null, null, null)));
        when(complexQuery.findComplexImages(VERSION_ID)).thenReturn(List.of(
            new ComplexImage("DOC-a53", "전경사진", "raw/a53.jpg", "화성동탄2 A-53블록 행복주택"),
            new ComplexImage("DOC-a41", "단지조감도", "raw/a41.jpg", "화성동탄2 A4-1블록 행복주택"),
            new ComplexImage("DOC-none", "전경사진", "raw/none.jpg", null)));
        when(signer.sign(anyString())).thenReturn(Optional.empty());

        List<Complex> complexes = service.getComplexes("N-LH-6").complexes();

        assertThat(complexes).extracting(complex -> complex.photo() == null ? null : complex.photo().fileId())
            .containsExactly("DOC-a41", "DOC-a53");
    }

    @Test
    void singleComplexGetsSignedPhotoByRule() {
        when(noticeQuery.findCurrentVersion("N-LH-3")).thenReturn(Optional.of(version()));
        when(complexQuery.findComplexes(VERSION_ID)).thenReturn(List.of(complex("과천 S12")));
        when(complexQuery.findComplexImages(VERSION_ID)).thenReturn(List.of(
            new ComplexImage("DOC-plan", "단지배치도", "raw/plan.jpg", null),
            new ComplexImage("DOC-bird", "단지조감도", "raw/bird.jpg", null),
            new ComplexImage("DOC-view", "전경사진", "raw/view.jpg", null)));
        OffsetDateTime expiresAt = OffsetDateTime.parse("2026-11-12T10:05:00+09:00");
        when(signer.sign("raw/view.jpg")).thenReturn(Optional.of(new SignedUrl("https://s3/raw/view.jpg", expiresAt)));

        NoticeComplexesResponse.Photo photo = service.getComplexes("N-LH-3").complexes().getFirst().photo();

        assertThat(photo).isNotNull();
        assertThat(photo.fileId()).isEqualTo("DOC-view");
        assertThat(photo.label()).isEqualTo("전경사진");
        assertThat(photo.url()).isEqualTo("https://s3/raw/view.jpg");
        assertThat(photo.expiresAt()).isEqualTo(expiresAt);
    }

    @Test
    void singleComplexWithoutPhotoLabelHasNoPhoto() {
        when(noticeQuery.findCurrentVersion("N-LH-4")).thenReturn(Optional.of(version()));
        when(complexQuery.findComplexes(VERSION_ID)).thenReturn(List.of(complex("정선사북")));
        when(complexQuery.findComplexImages(VERSION_ID)).thenReturn(List.of(
            new ComplexImage("DOC-plan", "평면도", "raw/plan.jpg", null)));

        assertThat(service.getComplexes("N-LH-4").complexes().getFirst().photo()).isNull();
    }

    @Test
    void unsignablePhotoKeepsFileIdWithoutUrl() {
        when(noticeQuery.findCurrentVersion("N-LH-5")).thenReturn(Optional.of(version()));
        when(complexQuery.findComplexes(VERSION_ID)).thenReturn(List.of(complex("과천 S12")));
        when(complexQuery.findComplexImages(VERSION_ID)).thenReturn(List.of(
            new ComplexImage("DOC-bird", "단지조감도", "raw/bird.jpg", null)));
        when(signer.sign("raw/bird.jpg")).thenReturn(Optional.empty());

        NoticeComplexesResponse.Photo photo = service.getComplexes("N-LH-5").complexes().getFirst().photo();

        assertThat(photo).isNotNull();
        assertThat(photo.fileId()).isEqualTo("DOC-bird");
        assertThat(photo.url()).isNull();
        assertThat(photo.expiresAt()).isNull();
    }

    @Test
    void noticeWithoutComplexesIsEmpty() {
        when(noticeQuery.findCurrentVersion("N-LH-2")).thenReturn(Optional.of(version()));
        when(complexQuery.findComplexes(VERSION_ID)).thenReturn(List.of());

        assertThat(service.getComplexes("N-LH-2").complexes()).isEmpty();
    }

    @Test
    void unknownNoticeIsNotFound() {
        when(noticeQuery.findCurrentVersion("N-NONE")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getComplexes("N-NONE"))
            .isInstanceOf(NoticeDetailNotFoundException.class);
    }

    private static NoticeComplex complex(String name) {
        return new NoticeComplex(0, name, null, null, null, null, null);
    }

    private static NoticeVersion version() {
        return new NoticeVersion(
            1L,
            "N-LH-1",
            "https://apply.lh.or.kr/",
            VERSION_ID,
            "NV-LH-1-1",
            1,
            null,
            0,
            "COMPLETE",
            "ACTIVE",
            "COMPLETE",
            "COMPLEX");
    }
}
