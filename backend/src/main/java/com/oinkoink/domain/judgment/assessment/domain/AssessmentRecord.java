package com.oinkoink.domain.judgment.assessment.domain;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import org.hibernate.annotations.Generated;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 판정 기록({@code housing.assessment_record}, -228 DDL). 판정 API가 JUDGED로 답한 실행 한 번이 한 행이다(-236).
 *
 * <p>저장한 뒤에는 바꾸지 않는다. DB 트리거가 UPDATE를 거부하고, 엔티티도 {@link Immutable}이라 변경을 내보내지 않는다.
 * JSON 칼럼은 판정 API 계약 모양(snake_case) 문자열 그대로 둔다. 변환은 {@code AssessmentRecordMapper}가 한다.
 */
@Entity
@Immutable
@Table(schema = "housing", name = "assessment_record")
public class AssessmentRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long assessmentRecordId;

    private Long memberId;

    private Long noticeId;

    private Long noticeVersionId;

    private int ruleRevision;

    private long inputVersion;

    /** judged·공고 대표 결과·공고 단위 물을 칸·applies */
    @JdbcTypeCode(SqlTypes.JSON)
    private String assessmentContextJson;

    /** 판정 API에 보낸 요청 그대로(-270 D32) */
    @JdbcTypeCode(SqlTypes.JSON)
    private String assessmentInputJson;

    /** 경로별 결과 전체(조건·사유 코드·근거 조항 id·표기 태그) */
    @JdbcTypeCode(SqlTypes.JSON)
    private String conditionAssessmentResultsJson;

    private String overallResult;

    @JdbcTypeCode(SqlTypes.JSON)
    private String rankResultsJson;

    @JdbcTypeCode(SqlTypes.JSON)
    private String scoreResultsJson;

    private String engineVersion;

    private String engineSchemaVersion;

    private String reuseKey;

    private OffsetDateTime assessedAt;

    /** DB 생성 칼럼(assessed_at의 서울 날짜). 저장 직후 DB에서 다시 읽어 채운다 */
    @SuppressWarnings("unused")
    @Generated
    @Column(insertable = false, updatable = false)
    private LocalDate assessedOnKst;

    protected AssessmentRecord() {
    }

    public AssessmentRecord(Long memberId, Long noticeId, Long noticeVersionId, int ruleRevision, long inputVersion,
        String assessmentContextJson, String assessmentInputJson, String conditionAssessmentResultsJson,
        String overallResult, String rankResultsJson, String scoreResultsJson, String engineVersion,
        String engineSchemaVersion, String reuseKey, OffsetDateTime assessedAt) {
        this.memberId = memberId;
        this.noticeId = noticeId;
        this.noticeVersionId = noticeVersionId;
        this.ruleRevision = ruleRevision;
        this.inputVersion = inputVersion;
        this.assessmentContextJson = assessmentContextJson;
        this.assessmentInputJson = assessmentInputJson;
        this.conditionAssessmentResultsJson = conditionAssessmentResultsJson;
        this.overallResult = overallResult;
        this.rankResultsJson = rankResultsJson;
        this.scoreResultsJson = scoreResultsJson;
        this.engineVersion = engineVersion;
        this.engineSchemaVersion = engineSchemaVersion;
        this.reuseKey = reuseKey;
        this.assessedAt = assessedAt;
    }

    public Long getAssessmentRecordId() {
        return assessmentRecordId;
    }

    public Long getMemberId() {
        return memberId;
    }

    public Long getNoticeId() {
        return noticeId;
    }

    public Long getNoticeVersionId() {
        return noticeVersionId;
    }

    public int getRuleRevision() {
        return ruleRevision;
    }

    public long getInputVersion() {
        return inputVersion;
    }

    public String getAssessmentContextJson() {
        return assessmentContextJson;
    }

    public String getAssessmentInputJson() {
        return assessmentInputJson;
    }

    public String getConditionAssessmentResultsJson() {
        return conditionAssessmentResultsJson;
    }

    public String getOverallResult() {
        return overallResult;
    }

    public String getRankResultsJson() {
        return rankResultsJson;
    }

    @SuppressWarnings("unused")
    public String getScoreResultsJson() {
        return scoreResultsJson;
    }

    public String getEngineVersion() {
        return engineVersion;
    }

    public String getEngineSchemaVersion() {
        return engineSchemaVersion;
    }

    public String getReuseKey() {
        return reuseKey;
    }

    public OffsetDateTime getAssessedAt() {
        return assessedAt;
    }

    public LocalDate getAssessedOnKst() {
        return assessedOnKst;
    }

}
