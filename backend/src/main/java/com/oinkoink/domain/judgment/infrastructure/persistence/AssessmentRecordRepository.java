package com.oinkoink.domain.judgment.infrastructure.persistence;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.oinkoink.domain.judgment.domain.entity.AssessmentRecord;

public interface AssessmentRecordRepository extends JpaRepository<AssessmentRecord, Long> {

    /** 재사용 후보. 키가 같은 기록 중 가장 최근 것 */
    Optional<AssessmentRecord> findFirstByReuseKeyOrderByAssessedAtDescAssessmentRecordIdDesc(String reuseKey);

    /** "이전 기준 결과". 같은 회원·같은 공고(버전 무관)의 가장 최근 기록 */
    Optional<AssessmentRecord> findFirstByMemberIdAndNoticeIdOrderByAssessedAtDescAssessmentRecordIdDesc(
        Long memberId, Long noticeId);

}
