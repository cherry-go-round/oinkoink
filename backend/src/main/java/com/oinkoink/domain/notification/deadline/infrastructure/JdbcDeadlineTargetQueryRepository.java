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
            select member_id, housing_application_record_id from housing.housing_application_record
            where not is_completed and current_status <> 'CONTRACTED' and notice_id is not null
            order by housing_application_record_id
            """).query((rs, row) -> new Target(rs.getLong(1), rs.getLong(2))).list();
    }
}
