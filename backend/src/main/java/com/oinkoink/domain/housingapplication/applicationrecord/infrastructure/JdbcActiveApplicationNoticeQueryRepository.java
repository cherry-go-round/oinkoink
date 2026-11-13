package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.notice.schedule.application.ActiveApplicationNoticeQueryRepository;

@Repository
public class JdbcActiveApplicationNoticeQueryRepository implements ActiveApplicationNoticeQueryRepository {
    private final JdbcClient jdbc;

    public JdbcActiveApplicationNoticeQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Set<Long> findNoticeIds(long memberId) {
        return Set.copyOf(jdbc.sql("""
            select distinct a.notice_id from housing.housing_application_record a
            join housing.notice n on n.notice_id = a.notice_id
            where a.member_id = :memberId and a.registration_kind = 'LINKED' and not a.is_completed
              and n.hidden_at is null
            """).param("memberId", memberId).query(Long.class).list());
    }
}
