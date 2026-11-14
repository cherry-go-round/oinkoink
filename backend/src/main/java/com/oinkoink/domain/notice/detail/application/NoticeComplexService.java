package com.oinkoink.domain.notice.detail.application;

import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.ComplexImage;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Coordinates;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Nearby;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NoticeComplex;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse.Category;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse.Complex;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse.Photo;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse.Place;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.detail.domain.ComplexPhotoRule;
import com.oinkoink.domain.notice.document.application.FileUrlSigner;
import com.oinkoink.domain.notice.document.application.FileUrlSigner.SignedUrl;

/**
 * 공고 단지 위치·생활환경(A28, -505). 현재 공고 버전의 기관 단지 목록을 그대로 내린다. 외부 API는 부르지 않는다
 * (위치·주변 시설은 AI 배치가 미리 구해 둔다). 단지 사진은 받은 단지 이미지 중 {@link ComplexPhotoRule}로 한 장을 골라
 * 서명해 싣는다(-737, 찜 F1 {@code complex.photo}와 같은 규칙).
 */
@Service
public class NoticeComplexService {

    private final NoticeQueryRepository noticeQueryRepository;
    private final NoticeComplexQueryRepository complexQueryRepository;
    private final FileUrlSigner fileUrlSigner;

    public NoticeComplexService(NoticeQueryRepository noticeQueryRepository,
        NoticeComplexQueryRepository complexQueryRepository, FileUrlSigner fileUrlSigner) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.complexQueryRepository = complexQueryRepository;
        this.fileUrlSigner = fileUrlSigner;
    }

    /**
     * 현재 공고 버전의 단지 목록.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public NoticeComplexesResponse getComplexes(String noticeId) {
        NoticeVersion version = noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        long versionId = version.noticeVersionId();
        List<NoticeComplex> complexes = complexQueryRepository.findComplexes(versionId);
        List<ComplexImage> images = complexes.isEmpty()
            ? List.of()
            : complexQueryRepository.findComplexImages(versionId);
        // 단지가 여럿이면 단지명이 같은 이미지에서 단지마다 고른다(-785)
        return new NoticeComplexesResponse(noticeId, complexes.stream()
            .map(complex -> toComplex(complex, findPhoto(images, complexes.size(), complex.name())))
            .toList());
    }

    private @Nullable Photo findPhoto(List<ComplexImage> images, int complexCount, @Nullable String complexName) {
        OptionalInt index = ComplexPhotoRule.findPhotoIndex(complexCount, complexName,
            images.stream().<@Nullable String>map(ComplexImage::complexName).toList(),
            images.stream().map(ComplexImage::label).toList());
        if (index.isEmpty()) {
            return null;
        }
        ComplexImage image = images.get(index.getAsInt());
        // A9와 같은 서명 주소. 서명 설정이 없으면 주소 없이 문서 id만 준다
        Optional<SignedUrl> signed = fileUrlSigner.sign(image.objectKey());
        return new Photo(image.fileId(), image.label(), signed.map(SignedUrl::url).orElse(null),
            signed.map(SignedUrl::expiresAt).orElse(null));
    }

    private static Complex toComplex(NoticeComplex complex, @Nullable Photo photo) {
        Coordinates coordinates = complex.coordinates();
        return new Complex(
            complex.complexIndex(),
            complex.name(),
            complex.address(),
            coordinates == null ? null : coordinates.latitude(),
            coordinates == null ? null : coordinates.longitude(),
            complex.householdCount(),
            complex.moveInMonth(),
            toNearby(complex.nearby()),
            photo);
    }

    private static NoticeComplexesResponse.@Nullable Nearby toNearby(@Nullable Nearby nearby) {
        if (nearby == null) {
            return null;
        }
        List<Category> categories = nearby.categories().stream()
            .map(category -> new Category(
                category.code(),
                category.label(),
                category.radiusM(),
                category.count(),
                category.places().stream()
                    .map(place -> new Place(place.name(), place.distanceM(), place.latitude(), place.longitude()))
                    .toList()))
            .toList();
        return new NoticeComplexesResponse.Nearby(nearby.radiusM(), categories);
    }
}
