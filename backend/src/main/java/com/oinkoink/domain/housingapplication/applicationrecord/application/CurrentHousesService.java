package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.CurrentHouses;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.CurrentHouses.House;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.Allocation;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RentCondition;

/**
 * 공고의 지금 버전·규칙 차수가 내놓은 주택({@link CurrentHouses})을 notice 모듈에서 읽는다(-534·-535). 신청 기록의 실제 신청
 * 대상(B2·B3)을 지금 차수의 주택으로 바꿀 때 쓴다. 찜과 신청 기록은 서로의 타입을 쓰지 않으며(-561), 찜 쪽은 {@code wishlist}에
 * 같은 기준의 부품을 따로 둔다(ADR 0027).
 */
@Service
class CurrentHousesService {
    private final NoticeQueryRepository noticeQueryRepository;

    CurrentHousesService(NoticeQueryRepository noticeQueryRepository) {
        this.noticeQueryRepository = noticeQueryRepository;
    }

    /**
     * 지금 차수의 모집단위 이름표와 공급 배정이 있는 주택. 공고 단위 배정(모집단위 없음, 물색형)은 찜할 주택이 아니라 뺀다.
     * 공급 배정이 하나도 없는 공고는 임대조건의 (모집단위, 주택형)을 주택으로 본다(-685). 공개한 분석 결과가 없으면 주택이
     * 하나도 없는 것으로 본다(부재 예외 없음).
     *
     * @param trackId 주면 그 신청 구분 배정이 있는 주택만. 배정이 없는 공고는 신청 구분이 적힌 임대조건 행만 그 신청 구분으로 거른다
     */
    @SuppressWarnings("SameParameterValue")
    CurrentHouses getCurrentHouses(NoticeVersion version, @Nullable String trackId) {
        //noinspection DuplicatedCode
        Integer revision = version.ruleRevision();
        if (revision == null) {
            return CurrentHouses.none();
        }
        long versionId = version.noticeVersionId();
        List<Allocation> allocations = noticeQueryRepository.findAllocations(versionId, revision);
        Set<House> offered = allocations.isEmpty()
            ? findRentHouses(versionId, revision, trackId)
            : allocations.stream()
                .filter(allocation -> allocation.recruitUnitId() != null)
                .filter(allocation -> trackId == null || trackId.equals(allocation.trackId()))
                .map(allocation -> new House(Objects.requireNonNull(allocation.recruitUnitId()),
                    allocation.houseType()))
                .collect(Collectors.toSet());
        return new CurrentHouses(noticeQueryRepository.findRecruitUnitKeys(versionId, revision), offered);
    }

    /** 배정이 없는 공고의 주택: 모집단위와 주택형이 있는 임대조건 행. 공고 단위 행은 찜할 주택이 아니라 뺀다. */
    private Set<House> findRentHouses(long versionId, int revision, @Nullable String trackId) {
        //noinspection DuplicatedCode
        return noticeQueryRepository.findRentConditions(versionId, revision).stream()
            .map(RentCondition::attachment)
            .filter(attachment -> attachment.recruitUnitId() != null && attachment.houseType() != null)
            .filter(attachment -> trackId == null || attachment.trackId() == null
                || trackId.equals(attachment.trackId()))
            .map(attachment -> new House(Objects.requireNonNull(attachment.recruitUnitId()),
                Objects.requireNonNull(attachment.houseType())))
            .collect(Collectors.toSet());
    }
}
