package com.oinkoink.domain.judgment.assessment.infrastructure;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.oinkoink.domain.judgment.assessment.domain.AssessmentRecord;

public interface AssessmentRecordRepository extends JpaRepository<AssessmentRecord, Long> {

    /** 재사용 후보. 키가 같은 기록 중 가장 최근 것 */
    Optional<AssessmentRecord> findFirstByReuseKeyOrderByAssessedAtDescAssessmentRecordIdDesc(String reuseKey);

    /** "이전 기준 결과" 후보. 같은 회원·같은 공고(버전 무관)·같은 입력 버전의 가장 최근 기록 */
    Optional<AssessmentRecord>
        findFirstByMemberIdAndNoticeIdAndInputVersionOrderByAssessedAtDescAssessmentRecordIdDesc(
            Long memberId, Long noticeId, long inputVersion);

    /** 같은 회원·같은 공고 버전·같은 규칙 차수의 가장 최근 기록(A17 임대조건 해당 여부, -299) */
    Optional<AssessmentRecord>
        findFirstByMemberIdAndNoticeVersionIdAndRuleRevisionOrderByAssessedAtDescAssessmentRecordIdDesc(
            Long memberId, Long noticeVersionId, int ruleRevision);

}
