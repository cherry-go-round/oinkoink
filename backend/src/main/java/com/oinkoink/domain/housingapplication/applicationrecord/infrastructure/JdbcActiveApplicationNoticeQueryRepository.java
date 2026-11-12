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
            select distinct notice_id from housing.housing_application_record
            where member_id = :memberId and registration_kind = 'LINKED' and not is_completed
            """).param("memberId", memberId).query(Long.class).list());
    }
}
