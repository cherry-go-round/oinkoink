package com.oinkoink.domain.notice.detail.application;

import java.util.List;
import java.util.Map;

import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.MissingField;

/**
 * 임대조건 행이 회원에게 해당하는지(A17 {@code condition.appliesToMe}, -299). 판정 모듈이 구현한다.
 *
 * <p>공고 모듈은 판정 모듈보다 앞 순서라 판정 모듈을 참조하지 않는다. 구현은 판정 API를 부르지 않고 저장된 판정 기록만 읽는다.
 */
public interface RentApplicabilityPort {

    /**
     * @return 임대조건 id(추출 계약 id) → 해당 여부. 판정 기록이 없으면 빈 맵이고, 화면은 모든 행을 「모름」(null)으로 본다
     */
    Map<String, Applicability> findApplicability(long memberId, long noticeVersionId, int ruleRevision);

    /**
     * @param appliesToMe TRUE·FALSE·UNKNOWN
     * @param missingFields UNKNOWN일 때 모르는 칸. 세대원 칸은 관계를 붙인다(A3과 같은 규칙)
     */
    record Applicability(String appliesToMe, List<MissingField> missingFields) {
    }
}
