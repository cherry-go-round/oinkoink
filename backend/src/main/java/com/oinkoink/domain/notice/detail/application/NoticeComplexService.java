package com.oinkoink.domain.notice.detail.application;

import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Coordinates;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Nearby;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NoticeComplex;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse.Category;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse.Complex;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse.Place;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;

/**
 * 공고 단지 위치·생활환경(A28, -505). 현재 공고 버전의 기관 단지 목록을 그대로 내린다. 외부 API는 부르지 않는다
 * (위치·주변 시설은 AI 배치가 미리 구해 둔다).
 */
@Service
public class NoticeComplexService {

    private final NoticeQueryRepository noticeQueryRepository;
    private final NoticeComplexQueryRepository complexQueryRepository;

    public NoticeComplexService(NoticeQueryRepository noticeQueryRepository,
        NoticeComplexQueryRepository complexQueryRepository) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.complexQueryRepository = complexQueryRepository;
    }

    /**
     * 현재 공고 버전의 단지 목록.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public NoticeComplexesResponse getComplexes(String noticeId) {
        NoticeVersion version = noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        List<Complex> complexes = complexQueryRepository.findComplexes(version.noticeVersionId()).stream()
            .map(NoticeComplexService::toComplex)
            .toList();
        return new NoticeComplexesResponse(noticeId, complexes);
    }

    private static Complex toComplex(NoticeComplex complex) {
        Coordinates coordinates = complex.coordinates();
        return new Complex(
            complex.name(),
            complex.address(),
            coordinates == null ? null : coordinates.latitude(),
            coordinates == null ? null : coordinates.longitude(),
            complex.householdCount(),
            complex.moveInMonth(),
            toNearby(complex.nearby()));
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
