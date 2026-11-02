package com.oinkoink.domain.notice.infrastructure;

import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.application.NoticeTrackQuery;

/**
 * {@link NoticeTrackQuery}의 SQL 구현(-355). 필요한 칸만 직접 읽는다. 쓰지 않는다.
 */
@Repository
@Transactional(readOnly = true)
public class JdbcNoticeTrackQuery implements NoticeTrackQuery {

    private final JdbcClient jdbcClient;

    public JdbcNoticeTrackQuery(JdbcClient jdbcClient) {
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
                where n.service_notice_id = :noticeId
                order by (nv.notice_version_id = n.current_notice_version_id) desc, nv.version_no desc
                limit 1
                """)
            .param("noticeId", noticeId)
            .query((rs, rowNum) -> new CurrentNoticeVersion(rs.getLong("notice_id"),
                rs.getLong("notice_version_id"), rs.getString("source_notice_version_id")))
            .optional();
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
