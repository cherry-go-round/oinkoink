package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.util.Collection;
import java.util.HashMap;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.applicationrecord.application.NoticeRecordCountQueryRepository;

@Repository
public class JdbcNoticeRecordCountQueryRepository implements NoticeRecordCountQueryRepository {
    private final JdbcClient jdbc;

    public JdbcNoticeRecordCountQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<Long, Integer> countByNoticeIds(long memberId, Collection<Long> noticeIds) {
        if (noticeIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, Integer> counts = new HashMap<>();
        jdbc.sql("""
            select notice_id, count(*)::int record_count from housing.housing_application_record
            where member_id = :memberId and registration_kind = 'LINKED' and notice_id in (:noticeIds)
            group by notice_id
            """).param("memberId", memberId).param("noticeIds", noticeIds)
            .query((rs, _) -> new NoticeCount(rs.getLong("notice_id"), rs.getInt("record_count"))).list()
            .forEach(count -> counts.put(count.noticeId(), count.recordCount()));
        return counts;
    }

    private record NoticeCount(long noticeId, int recordCount) {
    }
}
