package com.oinkoink.domain.housingapplication.application;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import com.oinkoink.domain.housingapplication.domain.MultipleApplicationRule;

/** 현재 공개 차수의 중복 조항과 본인 기록만 읽는 계약. 삭제·직접 입력·종료 기록은 반환하지 않는다. */
public interface MultipleApplicationReviewQueryRepository {
    List<Context> findRecords(long memberId, Set<Long> ids);

    Optional<String> findProductKey(String noticeId);

    /** 공급유형 키별 표시명. 매핑이 없는 키는 결과에 없다. */
    Map<String, String> findProductNames(Set<String> productKeys);

    record Context(long applicationId, String sourceVersionId, int ruleRevision,
        MultipleApplicationRule.Record record, MultipleApplicationRule.Procedure procedure,
        List<SourceRestriction> restrictions) { }

    record SourceRestriction(String restrictionId, MultipleApplicationRule.Restriction rule) { }
}
