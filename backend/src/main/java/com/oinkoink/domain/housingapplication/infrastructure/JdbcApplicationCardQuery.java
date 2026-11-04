package com.oinkoink.domain.housingapplication.infrastructure;

import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.application.ApplicationCardQuery;

@Repository
public class JdbcApplicationCardQuery implements ApplicationCardQuery {
    private final JdbcClient jdbc;

    public JdbcApplicationCardQuery(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Card> findActiveCards(long memberId) {
        return jdbc.sql("""
            select a.housing_application_record_id, n.service_notice_id,
                   coalesce(n.agency, a.manual_metadata_json ->> 'agency') as agency,
                   coalesce(v.payload_json ->> 'title', n.title, a.manual_notice_name) as title, a.current_status,
                   c.applicant_type, c.supply_class, c.source_apply_track_id
            from housing.housing_application_record a
            left join housing.notice n on n.notice_id = a.notice_id
            left join housing.notice_version v on v.notice_version_id = n.current_notice_version_id
            left join housing.housing_application_category c on c.apply_track_id = a.apply_track_id
            where a.member_id = :memberId and not a.is_completed
            order by a.created_at desc, a.housing_application_record_id desc
            """).param("memberId", memberId).query((rs, row) -> new Card(
                rs.getLong("housing_application_record_id"), rs.getString("service_notice_id"),
                rs.getString("agency"), rs.getString("title"), rs.getString("current_status"),
                rs.getString("applicant_type"), rs.getString("supply_class"),
                rs.getString("source_apply_track_id"))).list();
    }
}
