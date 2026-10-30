package com.oinkoink.domain.judgment.repository;

import java.time.OffsetDateTime;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 판정 기록·재사용 판단에 필요한 회원·공고 버전 값을 읽는다(-236, 임시).
 *
 * <p>회원·프로필(-168)과 ai 스키마 조회 계층(-233)이 생기면 그쪽 조회로 바꾼다. 그때까지 필요한 칸만 SQL로 직접 읽는다.
 * 읽기만 한다.
 */
@Repository
public class JudgmentTargetReader {

    private final JdbcClient jdbcClient;

    public JudgmentTargetReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * 인증이 생기기 전까지 {@code X-User-Id} 값을 {@code kakao_subject}로 보고 찾는다.
     */
    public Optional<JudgmentMember> findMember(String userId) {
        return jdbcClient.sql("""
                select member_id, input_version
                from housing.member
                where kakao_subject = :userId
                """)
            .param("userId", userId)
            .query((rs, rowNum) -> new JudgmentMember(rs.getLong("member_id"), rs.getLong("input_version")))
            .optional();
    }

    /**
     * 판정 개방 여부는 공고의 공급 유형 매핑 값이다. 매핑이 없는 공고는 열리지 않은 것으로 본다(DDL 기본값 false와 같다).
     */
    public Optional<JudgmentNoticeVersion> findNoticeVersion(String sourceNoticeVersionId) {
        return jdbcClient.sql("""
                select nv.notice_version_id, nv.notice_id, nv.rule_revision, nv.schema_version,
                       coalesce(stm.judgment_enabled, false) as judgment_enabled, stm.judgment_enabled_at
                from housing.notice_version nv
                join housing.notice n on n.notice_id = nv.notice_id
                left join housing.supply_type_mapping stm on stm.supply_type_mapping_id = n.supply_type_mapping_id
                where nv.source_notice_version_id = :sourceId
                """)
            .param("sourceId", sourceNoticeVersionId)
            .query((rs, rowNum) -> new JudgmentNoticeVersion(
                rs.getLong("notice_version_id"),
                rs.getLong("notice_id"),
                sourceNoticeVersionId,
                rs.getObject("rule_revision", Integer.class),
                rs.getString("schema_version"),
                rs.getBoolean("judgment_enabled"),
                rs.getObject("judgment_enabled_at", OffsetDateTime.class)))
            .optional();
    }

    public record JudgmentMember(long memberId, long inputVersion) {
    }

    /**
     * @param ruleRevision 활성 규칙 차수. 아직 공개된 규칙이 없으면 null
     * @param judgmentEnabledAt 지금 판정 개방 설정이 적용된 시각. 기록하지 않았으면 null
     */
    public record JudgmentNoticeVersion(
        long noticeVersionId,
        long noticeId,
        String sourceNoticeVersionId,
        Integer ruleRevision,
        String schemaVersion,
        boolean judgmentEnabled,
        OffsetDateTime judgmentEnabledAt) {
    }

}
