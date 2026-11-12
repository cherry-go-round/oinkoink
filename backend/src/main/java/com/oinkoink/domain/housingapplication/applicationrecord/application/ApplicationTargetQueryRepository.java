package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.AppliedHouse;

/**
 * 신청 기록에 적어 둔 실제 신청 대상(-535). 등록(B10) 때 그 공고의 저장한 주택을 옮겨 적은 주택 키(모집단위 이름표 × 주택형)다.
 * 신청 관리 카드(B2·B3)의 「주택 바로보기 ›」가 쓴다.
 */
public interface ApplicationTargetQueryRepository {

    /**
     * @param applicationIds 신청 기록 id. 다른 회원 기록은 없는 것으로 본다
     * @return 신청 기록 id → 적어 둔 실제 신청 대상. 적어 두지 않은 기록은 키가 없다
     */
    Map<Long, AppliedHouse> findActualTargets(long memberId, Collection<Long> applicationIds);

    /**
     * 신청 기록 한 건의 실제 신청 대상(B3).
     *
     * @return 적어 두지 않았거나 다른 회원 기록이면 비어 있다
     */
    Optional<AppliedHouse> findActualTarget(long memberId, long applicationId);
}
