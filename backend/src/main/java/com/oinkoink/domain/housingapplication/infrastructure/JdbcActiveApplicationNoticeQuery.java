package com.oinkoink.domain.housingapplication.infrastructure;

import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.application.ActiveApplicationNoticeQuery;

@Repository
public class JdbcActiveApplicationNoticeQuery implements ActiveApplicationNoticeQuery {
    private final JdbcClient jdbc;

    public JdbcActiveApplicationNoticeQuery(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Set<Long> findNoticeIds(long memberId) {
        return Set.copyOf(jdbc.sql("""
            select distinct notice_id from housing.housing_application_record
            where member_id = :memberId and registration_kind = 'LINKED' and current_status <> 'CLOSED'
            """).param("memberId", memberId).query(Long.class).list());
    }
}
