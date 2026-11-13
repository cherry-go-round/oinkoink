package com.oinkoink.domain.notice.detail.infrastructure;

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
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;

/**
 * {@link NoticeTrackQueryRepository}의 SQL 구현(-355). 필요한 칸만 직접 읽는다. 쓰지 않는다.
 */
@Repository
@Transactional(readOnly = true)
public class JdbcNoticeTrackQueryRepository implements NoticeTrackQueryRepository {

    private static final String SUBTRACT_POINTS = "SUBTRACT_POINTS";

    private static final String JUDGMENT_VERSION_SELECT = """
        select nv.notice_version_id, nv.notice_id, nv.source_notice_version_id, nv.rule_revision, nv.schema_version,
               coalesce(stm.judgment_enabled, false) as judgment_enabled, stm.judgment_enabled_at
        from housing.notice_version nv
        join housing.notice n on n.notice_id = nv.notice_id
        left join housing.supply_type_mapping stm on stm.supply_type_mapping_id = n.supply_type_mapping_id
        """;

    private final JdbcClient jdbcClient;

    public JdbcNoticeTrackQueryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * 현재 버전은 {@code notice.current_notice_version_id}다. 아직 비어 있으면 버전 번호가 가장 큰 버전을 쓴다.
     */
    @Override
    public Optional<CurrentNoticeVersion> findCurrentVersion(String noticeId) {
        return jdbcClient.sql("""
                select n.notice_id, nv.notice_version_id, nv.source_notice_version_id
                from housing.notice n
                join housing.notice_version nv on nv.notice_id = n.notice_id
                where n.service_notice_id = :noticeId and n.hidden_at is null
                order by (nv.notice_version_id = n.current_notice_version_id) desc, nv.version_no desc
                limit 1
                """)
            .param("noticeId", noticeId)
            .query((rs, rowNum) -> new CurrentNoticeVersion(rs.getLong("notice_id"),
                rs.getLong("notice_version_id"), rs.getString("source_notice_version_id")))
            .optional();
    }

    @Override
    public Optional<JudgmentVersion> findJudgmentVersion(String sourceNoticeVersionId) {
        return jdbcClient.sql(JUDGMENT_VERSION_SELECT + "where nv.source_notice_version_id = :sourceId")
            .param("sourceId", sourceNoticeVersionId)
            .query((rs, rowNum) -> toJudgmentVersion(rs))
            .optional();
    }

    @Override
    public List<JudgmentVersion> findJudgmentVersions(List<String> sourceNoticeVersionIds) {
        if (sourceNoticeVersionIds.isEmpty()) {
            return List.of();
        }
        Map<String, JudgmentVersion> found = jdbcClient
            .sql(JUDGMENT_VERSION_SELECT + "where nv.source_notice_version_id in (:sourceIds)")
            .param("sourceIds", sourceNoticeVersionIds)
            .query((rs, rowNum) -> toJudgmentVersion(rs))
            .list()
            .stream()
            .collect(Collectors.toMap(JudgmentVersion::sourceNoticeVersionId, Function.identity()));
        return sourceNoticeVersionIds.stream().distinct().map(found::get).filter(Objects::nonNull).toList();
    }

    private static JudgmentVersion toJudgmentVersion(ResultSet rs) throws SQLException {
        return new JudgmentVersion(
            rs.getLong("notice_version_id"),
            rs.getLong("notice_id"),
            rs.getString("source_notice_version_id"),
            rs.getObject("rule_revision", Integer.class),
            rs.getString("schema_version"),
            rs.getBoolean("judgment_enabled"),
            rs.getObject("judgment_enabled_at", OffsetDateTime.class));
    }

    @Override
    public List<NoticeTrack> findTracks(long noticeVersionId, int ruleRevision) {
        return jdbcClient.sql("""
                select c.source_apply_track_id, c.applicant_type, c.supply_class, c.apply_unit,
                       count(a.supply_allocation_id) as allocation_count, coalesce(sum(a.units), 0) as units
                from housing.housing_application_category c
                left join housing.supply_allocation a
                    on a.apply_track_id = c.apply_track_id
                    and a.notice_version_id = c.notice_version_id
                    and a.rule_revision = c.rule_revision
                where c.notice_version_id = :noticeVersionId and c.rule_revision = :ruleRevision
                group by c.apply_track_id, c.source_apply_track_id, c.applicant_type, c.supply_class, c.apply_unit
                order by c.apply_track_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, rowNum) -> {
                String applyUnit = rs.getString("apply_unit");
                int count = rs.getInt("allocation_count");
                TrackAllocation allocation = count == 0
                    ? null
                    : new TrackAllocation(applyUnit, count, rs.getInt("units"));
                return new NoticeTrack(rs.getString("source_apply_track_id"), rs.getString("applicant_type"),
                    rs.getString("supply_class"), applyUnit, allocation);
            })
            .list();
    }

    /**
     * 현재 버전은 {@link #findCurrentVersion}과 같은 규칙으로 고른다.
     */
    @Override
    public Optional<NoticeVersionDates> findVersionDates(long noticeVersionId) {
        return jdbcClient.sql("""
                select nv.notice_date, nv.version_no,
                       cur.notice_version_id as current_id, cur.notice_date as current_date
                from housing.notice_version nv
                join housing.notice n on n.notice_id = nv.notice_id
                join lateral (
                    select c.notice_version_id, c.notice_date
                    from housing.notice_version c
                    where c.notice_id = n.notice_id
                    order by (c.notice_version_id = n.current_notice_version_id) desc, c.version_no desc
                    limit 1
                ) cur on true
                where nv.notice_version_id = :noticeVersionId
                """)
            .param("noticeVersionId", noticeVersionId)
            .query((rs, rowNum) -> new NoticeVersionDates(
                rs.getObject("notice_date", LocalDate.class),
                rs.getInt("version_no") > 1,
                rs.getLong("current_id") == noticeVersionId,
                rs.getObject("current_date", LocalDate.class)))
            .optional();
    }

    @Override
    public Optional<TrackKey> findCurrentTrack(long noticeVersionId, String trackId) {
        return jdbcClient.sql("""
                select c.rule_revision, c.apply_track_id
                from housing.notice_version nv
                join housing.housing_application_category c
                    on c.notice_version_id = nv.notice_version_id
                    and c.rule_revision = nv.rule_revision
                where nv.notice_version_id = :noticeVersionId and c.source_apply_track_id = :trackId
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("trackId", trackId)
            .query((rs, rowNum) -> new TrackKey(rs.getInt("rule_revision"), rs.getLong("apply_track_id")))
            .optional();
    }

    @Override
    public boolean hasTrackInNotice(long noticeId, String trackId) {
        return jdbcClient.sql("""
                select exists (
                    select 1
                    from housing.notice_version nv
                    join housing.housing_application_category c on c.notice_version_id = nv.notice_version_id
                    where nv.notice_id = :noticeId and c.source_apply_track_id = :trackId
                )
                """)
            .param("noticeId", noticeId)
            .param("trackId", trackId)
            .query(Boolean.class)
            .single();
    }

    @Override
    public Map<String, String> findDocRequirementLabels(long noticeVersionId, int ruleRevision,
        List<String> docRequirementIds) {
        if (docRequirementIds.isEmpty()) {
            return Map.of();
        }
        return jdbcClient.sql("""
                select source_doc_requirement_id, coalesce(payload_json->>'source_label', name) as label
                from housing.document_requirement
                where notice_version_id = :noticeVersionId and rule_revision = :ruleRevision
                    and source_doc_requirement_id in (:ids)
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .param("ids", docRequirementIds)
            .query((rs, rowNum) -> Map.entry(
                Objects.requireNonNull(rs.getString("source_doc_requirement_id")),
                Objects.requireNonNullElse(rs.getString("label"), "")))
            .list()
            .stream()
            .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue, (first, second) -> first));
    }

    @Override
    public List<PointsRule> findPointsRules(long noticeVersionId, int ruleRevision, List<String> ruleIds) {
        if (ruleIds.isEmpty()) {
            return List.of();
        }
        return jdbcClient.sql("""
                select source_rule_id, payload_json->>'subject_label' as label,
                    (payload_json->'effect'->>'value')::numeric as points,
                    payload_json->'effect'->>'kind' as effect_kind,
                    payload_json->>'points_exclusive_group' as exclusive_group
                from housing.assessment_rule
                where notice_version_id = :noticeVersionId and rule_revision = :ruleRevision
                    and source_rule_id in (:ids)
                    and payload_json->>'subject_label' is not null
                    and payload_json->'effect'->>'value' is not null
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .param("ids", ruleIds)
            .query((rs, rowNum) -> {
                int points = Objects.requireNonNull(rs.getBigDecimal("points")).intValue();
                return new PointsRule(
                    Objects.requireNonNull(rs.getString("source_rule_id")),
                    Objects.requireNonNull(rs.getString("label")),
                    SUBTRACT_POINTS.equals(rs.getString("effect_kind")) ? -Math.abs(points) : points,
                    rs.getString("exclusive_group"));
            })
            .list();
    }

    @Override
    public List<NoticeRegion> findRegions(long noticeVersionId, int ruleRevision) {
        boolean unclear = jdbcClient.sql("""
                select exists (
                    select 1 from housing.recruitment_unit u
                    left join housing.recruitment_unit_region l on l.recruit_unit_id = u.recruit_unit_id
                    where u.notice_version_id = :noticeVersionId and u.rule_revision = :ruleRevision
                        and (l.region_scope is null or l.region_scope <> 'REGIONAL'))
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query(Boolean.class)
            .single();
        if (unclear) {
            return List.of();
        }
        return jdbcClient.sql("""
                select distinct r.region_code, r.province_code, r.parent_code, r.full_name, r.district_name,
                       p.full_name as province_full_name
                from housing.recruitment_unit u
                join housing.recruitment_unit_region l on l.recruit_unit_id = u.recruit_unit_id
                join housing.region r on r.region_code = l.region_code
                join housing.region p on p.region_code = r.province_code
                where u.notice_version_id = :noticeVersionId and u.rule_revision = :ruleRevision
                order by r.region_code
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, rowNum) -> new NoticeRegion(
                Objects.requireNonNull(rs.getString("region_code")),
                Objects.requireNonNull(rs.getString("province_code")),
                rs.getString("parent_code"),
                Objects.requireNonNull(rs.getString("full_name")),
                Objects.requireNonNull(rs.getString("province_full_name")),
                rs.getString("district_name")))
            .list();
    }

    @Override
    public boolean isAnalysisFailed(long noticeVersionId) {
        return jdbcClient.sql("""
                select processing_status
                from housing.notice_revision
                where notice_version_id = :noticeVersionId
                order by rule_revision desc
                limit 1
                """)
            .param("noticeVersionId", noticeVersionId)
            .query(String.class)
            .optional()
            .map("FAILED"::equals)
            .orElse(false);
    }
}
