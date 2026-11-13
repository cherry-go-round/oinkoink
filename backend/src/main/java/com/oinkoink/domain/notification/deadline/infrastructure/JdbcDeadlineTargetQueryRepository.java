package com.oinkoink.domain.notification.deadline.infrastructure;

import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.notification.deadline.application.DeadlineTargetQueryRepository;

/** 기한 알림을 계산할 진행 중 공고 연결 신청. */
@Repository
public class JdbcDeadlineTargetQueryRepository implements DeadlineTargetQueryRepository {
    private final JdbcClient jdbc;

    public JdbcDeadlineTargetQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Target> findTargets() {
        return jdbc.sql("""
            select a.member_id, a.housing_application_record_id from housing.housing_application_record a
            join housing.notice n on n.notice_id = a.notice_id
            where not a.is_completed and a.current_status <> 'CONTRACTED' and n.hidden_at is null
            order by a.housing_application_record_id
            """).query((rs, row) -> new Target(rs.getLong(1), rs.getLong(2))).list();
    }
}
