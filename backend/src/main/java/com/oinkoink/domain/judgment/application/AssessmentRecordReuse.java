package com.oinkoink.domain.judgment.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;

import com.oinkoink.domain.judgment.domain.entity.AssessmentRecord;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Judged;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper.RecordTarget;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentMember;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentNoticeVersion;
import com.oinkoink.domain.judgment.infrastructure.persistence.ReuseKeyCalculator;
import com.oinkoink.domain.judgment.infrastructure.persistence.ReuseKeyCalculator.ReuseKeySource;

/**
 * 판정 기록 재사용·저장(-236)과 이전 기준 결과 찾기. A1·A2({@link NoticeAssessmentService})가 쓴다.
 */
final class AssessmentRecordReuse {

    private static final Logger log = LoggerFactory.getLogger(AssessmentRecordReuse.class);

    private final AssessmentRecordRepository recordRepository;
    private final AssessmentRecordMapper recordMapper;
    private final ReuseKeyCalculator reuseKeyCalculator;
    private final Clock clock;
    private final String engineVersion;

    AssessmentRecordReuse(AssessmentRecordRepository recordRepository, AssessmentRecordMapper recordMapper,
        ReuseKeyCalculator reuseKeyCalculator, Clock clock, String engineVersion) {
        this.recordRepository = recordRepository;
        this.recordMapper = recordMapper;
        this.reuseKeyCalculator = reuseKeyCalculator;
        this.clock = clock;
        this.engineVersion = engineVersion;
    }

    /**
     * 키가 같아도 원래 비교 칸을 다시 확인하고(키는 유일키가 아님), 판정을 다시 연 시각 이후 기록만,
     * 신청일 기준 기록은 오늘(서울) 판정한 것만 쓴다.
     */
    Optional<AssessmentRecord> findReusable(JudgmentMember member, JudgmentNoticeVersion notice,
        JudgmentDetailRequest request) {
        if (notice.ruleRevision() == null) {
            return Optional.empty();
        }
        String reuseKey = reuseKeyCalculator.calculate(new ReuseKeySource(member.memberId(), member.inputVersion(),
            notice.sourceNoticeVersionId(), notice.ruleRevision(), notice.schemaVersion(), engineVersion, request));
        LocalDate today = LocalDate.now(clock);
        return recordRepository.findFirstByReuseKeyOrderByAssessedAtDescAssessmentRecordIdDesc(reuseKey)
            .filter(record -> record.getMemberId() == member.memberId()
                && record.getInputVersion() == member.inputVersion()
                && record.getNoticeVersionId() == notice.noticeVersionId()
                && record.getRuleRevision() == notice.ruleRevision()
                && engineVersion.equals(record.getEngineVersion())
                && notice.schemaVersion().equals(record.getEngineSchemaVersion()))
            // 판정을 다시 연 뒤에는 그 전 기록을 쓰지 않는다(DDL judgment_enabled_at 주석)
            .filter(record -> notice.judgmentEnabledAt() == null
                || !record.getAssessedAt().isBefore(notice.judgmentEnabledAt()))
            .filter(record -> !recordMapper.readJudged(record).usesApplyDate()
                || today.equals(record.getAssessedOnKst()));
    }

    /**
     * JUDGED 응답을 기록으로 남긴다. judged·공고 대표 결과가 없거나 저장에 실패하면 남기지 않고 비어 있다.
     */
    Optional<AssessmentRecord> save(RecordTarget target, JudgmentDetailRequest request,
        JudgmentDetailResponse response, OffsetDateTime assessedAt) {
        Judged judged = response.judged();
        if (judged == null || response.notice() == null) {
            log.warn("판정 기록을 남기지 않음: judged 또는 공고 대표 결과가 없다. noticeVersionId={}",
                request.noticeVersionId());
            return Optional.empty();
        }
        // 저장 키는 판정 API가 실제로 쓴 값으로 만든다. 조회 전 값과 다르면 다음 조회에서 다시 판정한다
        String reuseKey = reuseKeyCalculator.calculate(new ReuseKeySource(target.memberId(), target.inputVersion(),
            judged.noticeVersionId(), judged.ruleRevision(), judged.schemaVersion(), judged.engineVersion(), request));
        try {
            // Spring Data save는 null을 돌려주지 않지만, 대역(mock) 저장소처럼 비어 오면 기록 없음으로 본다
            return Optional.ofNullable(
                recordRepository.save(recordMapper.toRecord(target, request, response, reuseKey, assessedAt)));
        } catch (DataIntegrityViolationException exception) {
            // 예: 응답의 rule_revision이 DB에 없는 분석 차수. 판정 결과는 그대로 보여 주고 기록만 남기지 않는다
            log.warn("판정 기록 저장 실패. noticeVersionId={}, ruleRevision={}", request.noticeVersionId(),
                judged.ruleRevision(), exception);
            return Optional.empty();
        }
    }

    /**
     * "이전 기준 결과"(-574). 같은 회원·같은 공고(버전 무관)의 가장 최근 기록 중 지금 입력 버전으로 판정한 것.
     * 내 정보를 바꾼 뒤에는 예전 정보로 낸 결과를 이전 기준 결과로 보이지 않는다.
     * 재사용과 같이 판정을 다시 연 시각 이전 기록은 쓰지 않는다.
     */
    Optional<AssessmentRecord> findPrevious(JudgmentMember member, JudgmentNoticeVersion notice) {
        return recordRepository
            .findFirstByMemberIdAndNoticeIdAndInputVersionOrderByAssessedAtDescAssessmentRecordIdDesc(
                member.memberId(), notice.noticeId(), member.inputVersion())
            .filter(record -> notice.judgmentEnabledAt() == null
                || !record.getAssessedAt().isBefore(notice.judgmentEnabledAt()));
    }
}
