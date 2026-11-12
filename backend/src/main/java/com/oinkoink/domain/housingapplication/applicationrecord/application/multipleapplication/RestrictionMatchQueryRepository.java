package com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.ReserveReplacementRule;

/** 현재 공개 차수의 중복 조항과 본인 기록만 읽는 계약. 삭제·직접 입력·종료 기록은 반환하지 않는다. */
public interface RestrictionMatchQueryRepository {
    List<MatchRecord> findRecords(long memberId, Set<Long> ids);

    /** 입주 영향 신호(380)가 될 수 있는 본인 기록. 요청 ID와 무관하게 읽고, 종료 사유가 있는 기록은 반환하지 않는다. */
    List<MatchRecord> findMoveInSignals(long memberId);

    Optional<String> findProductKey(String noticeId);

    Optional<MatchRecord> findNotice(String noticeId);

    /** B14 예비 대조 전용. 진행 중 예비 기록만 읽으며 현재 공개 차수가 없어도 확인된 공고 사실을 보존한다. */
    List<MatchRecord> findReserveRecordsForNotice(long memberId, Set<Long> ids);

    /** B14 예비 대조 전용 대상 공고. 미공개 차수의 조항과 일정은 읽지 않는다. */
    Optional<MatchRecord> findReserveNotice(String noticeId);

    /** 공급유형 키별 표시명. 매핑이 없는 키는 결과에 없다. */
    Map<String, String> findProductNames(Set<String> productKeys);

    record MatchRecord(long applicationId, String sourceVersionId, int ruleRevision,
        MultipleApplicationRule.Record record, MultipleApplicationRule.Procedure procedure,
        List<SourceRestriction> restrictions, ReserveReplacementRule.Facts facts) {
        /** 짝짓기 사실을 모르는 경우. 법정 유형이 없으므로 예비 지위 교체 짝짓기에서 빠진다. */
        public MatchRecord(long applicationId, String sourceVersionId, int ruleRevision,
            MultipleApplicationRule.Record record, MultipleApplicationRule.Procedure procedure,
            List<SourceRestriction> restrictions) {
            this(applicationId, sourceVersionId, ruleRevision, record, procedure, restrictions,
                new ReserveReplacementRule.Facts(null, null, false, null, null));
        }
    }

    record SourceRestriction(String restrictionId, MultipleApplicationRule.Restriction rule) { }
}
