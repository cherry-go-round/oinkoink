package com.oinkoink.domain.judgment.infrastructure.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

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

    private static final String NOTICE_VERSION_SELECT = """
        select nv.notice_version_id, nv.notice_id, nv.source_notice_version_id, nv.rule_revision, nv.schema_version,
               coalesce(stm.judgment_enabled, false) as judgment_enabled, stm.judgment_enabled_at
        from housing.notice_version nv
        join housing.notice n on n.notice_id = nv.notice_id
        left join housing.supply_type_mapping stm on stm.supply_type_mapping_id = n.supply_type_mapping_id
        """;

    private final JdbcClient jdbcClient;

    public JudgmentTargetReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * 토큰의 회원 id로 찾는다(-355). 입력 버전은 판정 기록 재사용 키에 들어간다.
     */
    public Optional<JudgmentMember> findMemberById(long memberId) {
        return jdbcClient.sql("""
                select member_id, input_version
                from housing.member
                where member_id = :memberId
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> new JudgmentMember(rs.getLong("member_id"), rs.getLong("input_version")))
            .optional();
    }

    /**
     * 회원 프로필을 마지막으로 고친 시각(-251 A3 `basis.profileUpdatedAt`).
     */
    public Optional<OffsetDateTime> findProfileUpdatedAt(long memberId) {
        return jdbcClient.sql("select profile_updated_at from housing.member where member_id = :memberId")
            .param("memberId", memberId)
            .query((rs, rowNum) -> rs.getObject("profile_updated_at", OffsetDateTime.class))
            .optional();
    }

    /**
     * 회원이 이 공고에서 지정한 신청 구분(A6 -358이 쓰는 자리)의 추출 계약 id. 지정하지 않았으면 비어 있다.
     */
    public Optional<String> findMyTrackId(long memberId, long noticeId) {
        return jdbcClient.sql("""
                select c.source_apply_track_id
                from housing.notice_specific_response r
                join housing.housing_application_category c on c.apply_track_id = r.apply_track_id
                where r.member_id = :memberId and r.notice_id = :noticeId
                """)
            .param("memberId", memberId)
            .param("noticeId", noticeId)
            .query(String.class)
            .optional();
    }

    /**
     * 여러 공고의 내 신청 구분(A6)을 한 번에 읽는다(다건 판정). 공고 id → 원천 신청 구분 id, 지정하지 않은 공고는 없다.
     */
    public Map<Long, String> findMyTrackIds(long memberId, List<Long> noticeIds) {
        if (noticeIds.isEmpty()) {
            return Map.of();
        }
        return jdbcClient.sql("""
                select r.notice_id, c.source_apply_track_id
                from housing.notice_specific_response r
                join housing.housing_application_category c on c.apply_track_id = r.apply_track_id
                where r.member_id = :memberId and r.notice_id in (:noticeIds)
                """)
            .param("memberId", memberId)
            .param("noticeIds", noticeIds)
            .query((rs, rowNum) -> Map.entry(rs.getLong("notice_id"), rs.getString("source_apply_track_id")))
            .list()
            .stream()
            .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    /**
     * 판정 개방 여부는 공고의 공급 유형 매핑 값이다. 매핑이 없는 공고는 열리지 않은 것으로 본다(DDL 기본값 false와 같다).
     */
    public Optional<JudgmentNoticeVersion> findNoticeVersion(String sourceNoticeVersionId) {
        return jdbcClient.sql(NOTICE_VERSION_SELECT + "where nv.source_notice_version_id = :sourceId")
            .param("sourceId", sourceNoticeVersionId)
            .query((rs, rowNum) -> toNoticeVersion(rs))
            .optional();
    }

    /**
     * 여러 공고 버전을 한 번에 읽는다(-280 다건 조회). 받은 id 순서대로 돌려주고, DB에 없는 id는 뺀다.
     */
    public List<JudgmentNoticeVersion> findNoticeVersions(List<String> sourceNoticeVersionIds) {
        if (sourceNoticeVersionIds.isEmpty()) {
            return List.of();
        }
        Map<String, JudgmentNoticeVersion> found = jdbcClient
            .sql(NOTICE_VERSION_SELECT + "where nv.source_notice_version_id in (:sourceIds)")
            .param("sourceIds", sourceNoticeVersionIds)
            .query((rs, rowNum) -> toNoticeVersion(rs))
            .list()
            .stream()
            .collect(Collectors.toMap(JudgmentNoticeVersion::sourceNoticeVersionId, Function.identity()));
        return sourceNoticeVersionIds.stream().distinct().map(found::get).filter(Objects::nonNull).toList();
    }

    /**
     * 공고 버전의 공고일. 원문에서 확인하지 못했으면(NULL) 비어 있다.
     */
    public Optional<LocalDate> findNoticeDate(long noticeVersionId) {
        return jdbcClient.sql("""
                select notice_date
                from housing.notice_version
                where notice_version_id = :noticeVersionId
                """)
            .param("noticeVersionId", noticeVersionId)
            .query((rs, rowNum) -> Optional.ofNullable(rs.getObject("notice_date", LocalDate.class)))
            .optional()
            .flatMap(Function.identity());
    }

    private static JudgmentNoticeVersion toNoticeVersion(ResultSet rs) throws SQLException {
        return new JudgmentNoticeVersion(
            rs.getLong("notice_version_id"),
            rs.getLong("notice_id"),
            rs.getString("source_notice_version_id"),
            rs.getObject("rule_revision", Integer.class),
            rs.getString("schema_version"),
            rs.getBoolean("judgment_enabled"),
            rs.getObject("judgment_enabled_at", OffsetDateTime.class));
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
