package com.oinkoink.domain.housingapplication.application;

import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.domain.CurrentHouses;
import com.oinkoink.domain.housingapplication.domain.CurrentHouses.House;
import com.oinkoink.domain.notice.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.NoticeVersion;

/**
 * 공고의 지금 버전·규칙 차수가 내놓은 주택({@link CurrentHouses})을 notice 모듈에서 읽는다(-534·-535). 찜(F1~F3)·저장한
 * 주택(F4~F6)·신청 관리 카드의 주택(B2·B3)이 같은 기준으로 찜한 주택을 지금 차수의 주택으로 바꾸도록 한 곳에 둔다.
 */
@Service
class CurrentHousesService {
    private final NoticeQueryRepository noticeQueryRepository;

    CurrentHousesService(NoticeQueryRepository noticeQueryRepository) {
        this.noticeQueryRepository = noticeQueryRepository;
    }

    /**
     * 지금 차수의 모집단위 이름표와 공급 배정이 있는 주택. 공고 단위 배정(모집단위 없음, 물색형)은 찜할 주택이 아니라 뺀다.
     * 공개한 분석 결과가 없으면 주택이 하나도 없는 것으로 본다(부재 예외 없음).
     *
     * @param trackId 주면 그 신청 구분 배정이 있는 주택만
     */
    CurrentHouses getCurrentHouses(NoticeVersion version, @Nullable String trackId) {
        Integer revision = version.ruleRevision();
        if (revision == null) {
            return CurrentHouses.none();
        }
        long versionId = version.noticeVersionId();
        Set<House> offered = noticeQueryRepository.findAllocations(versionId, revision).stream()
            .filter(allocation -> allocation.recruitUnitId() != null)
            .filter(allocation -> trackId == null || trackId.equals(allocation.trackId()))
            .map(allocation -> new House(Objects.requireNonNull(allocation.recruitUnitId()), allocation.houseType()))
            .collect(Collectors.toSet());
        return new CurrentHouses(noticeQueryRepository.findRecruitUnitKeys(versionId, revision), offered);
    }
}
